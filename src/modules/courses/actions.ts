"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { safeSetupReturn } from "@/lib/setup";
import { queueInboxRecalculation } from "@/modules/inbox/recalculate";
import { requireUser } from "@/server/session";
import { AddedOnSchema, COURSE_FIELDS, CourseSchema, CourseStatusMoveSchema, STATUS_MOVE_FIELDS } from "./schema";
import { createCourse, deleteCourse, dropCourse, readdCourse, updateCourse } from "./service";

export type CourseFormState = FormState;

const NOT_FOUND = {
  "not-found": "That course was not found.",
  "term-not-found": "That term was not found. Please choose another.",
} as const;

export async function saveCourseAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const values = { ...formValues(formData, COURSE_FIELDS), addedOn: formText(formData, "addedOn") };
  const parsed = CourseSchema.safeParse(values);
  const addedOn = AddedOnSchema.safeParse(values.addedOn);
  if (!parsed.success || !addedOn.success) {
    const fieldErrors = {
      ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors),
      ...(addedOn.success ? {} : { addedOn: addedOn.error.issues.map((i) => i.message) }),
    };
    return { ...fail("Please fix the highlighted fields.", fieldErrors), values };
  }

  let courseId = id;
  try {
    if (id) {
      const result = await updateCourse(user.id, id, parsed.data);
      if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
    } else {
      const result = await createCourse(user.id, parsed.data, { addedOn: addedOn.data });
      if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
      courseId = result.id;
    }
  } catch (error) {
    console.error("saveCourse failed", error);
    return { ...fail("Could not save the course. Please try again."), values };
  }

  queueInboxRecalculation(user.id, "COURSES_CHANGED");
  revalidatePath("/", "layout");
  redirect(safeSetupReturn(formText(formData, "returnTo")) ?? `/academic/courses/${courseId}`);
}

const MOVE_ERRORS = {
  "not-found": "That course was not found.",
  "wrong-status": "The course's status changed in the meantime. Reload the page and try again.",
} as const;

async function moveStatus(formData: FormData, move: typeof dropCourse | typeof readdCourse): Promise<CourseFormState> {
  const user = await requireUser();
  const values = formValues(formData, STATUS_MOVE_FIELDS);
  const parsed = CourseStatusMoveSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const result = await move(user.id, parsed.data.id, { on: parsed.data.on, note: parsed.data.note });
    if (!result.ok) return { ...fail(MOVE_ERRORS[result.reason]), values };
  } catch (error) {
    console.error("course status change failed", error);
    return { ...fail("Could not save the change. Please try again."), values };
  }
  queueInboxRecalculation(user.id, "COURSES_CHANGED");
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function dropCourseAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  return moveStatus(formData, dropCourse);
}

export async function readdCourseAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  return moveStatus(formData, readdCourse);
}

export async function deleteCourseAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const confirmTitle = formText(formData, "confirmTitle");
  const result = await deleteCourse(user.id, id, confirmTitle);
  if (!result.ok) {
    return result.reason === "confirmation-mismatch"
      ? { ...fail("Type the course title exactly as shown to delete it.", { confirmTitle: ["This doesn't match the course title."] }), values: { confirmTitle } }
      : fail("That course was not found.");
  }
  queueInboxRecalculation(user.id, "COURSES_CHANGED");
  revalidatePath("/", "layout");
  redirect("/academic");
}
