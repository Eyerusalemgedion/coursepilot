"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { COURSE_FIELDS, CourseSchema } from "./schema";
import { createCourse, deleteCourse, updateCourse } from "./service";

export type CourseFormState = FormState;

const NOT_FOUND = {
  "not-found": "That course was not found.",
  "term-not-found": "That term was not found. Please choose another.",
} as const;

export async function saveCourseAction(_prev: CourseFormState, formData: FormData): Promise<CourseFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const values = formValues(formData, COURSE_FIELDS);
  const parsed = CourseSchema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  let courseId = id;
  try {
    if (id) {
      const result = await updateCourse(user.id, id, parsed.data);
      if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
    } else {
      const result = await createCourse(user.id, parsed.data);
      if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
      courseId = result.id;
    }
  } catch (error) {
    console.error("saveCourse failed", error);
    return { ...fail("Could not save the course. Please try again."), values };
  }

  revalidatePath("/", "layout");
  redirect(`/academic/courses/${courseId}`);
}

export async function deleteCourseAction(formData: FormData) {
  const user = await requireUser();
  await deleteCourse(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect("/academic");
}
