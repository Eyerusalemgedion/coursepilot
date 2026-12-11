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
import { createCourse, createCourses, deleteCourse, dropCourse, existingCourseCodes, readdCourse, updateCourse } from "./service";
import { MAX_ROWS, MAX_TEXT, parseCourseList } from "@/lib/course-list";
import { toReviewRow, type CourseListState, type ReviewRow } from "./course-list";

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

// ---- "Paste your course list" (O7) --------------------------------------------
// One action, two steps: "read" turns pasted text into draft rows for review;
// "save" validates the reviewed rows like the normal course form and adds them.

const PastedTextSchema = z.string().max(MAX_TEXT, { error: `Paste at most ${MAX_TEXT} characters.` });

export async function courseListAction(prev: CourseListState, formData: FormData): Promise<CourseListState> {
  const user = await requireUser();
  const intent = formText(formData, "intent");
  const text = formData.get("text")?.toString() ?? "";
  const termId = formText(formData, "termId");

  if (intent === "restart") return { phase: "input", text };

  if (intent === "read") {
    const parsed = PastedTextSchema.safeParse(text);
    if (!parsed.success) return { phase: "input", text: text.slice(0, MAX_TEXT), error: parsed.error.issues[0].message };
    const result = parseCourseList(parsed.data);
    if (result.drafts.length === 0) {
      return {
        phase: "input",
        text,
        error: "No course codes found. Each course needs its code on the same line, for example “CS401 Distributed Systems”.",
      };
    }
    const existing = await existingCourseCodes(user.id);
    return { phase: "review", text, termId, rows: result.drafts.map((d) => toReviewRow(d, existing)), unrecognised: result.unrecognised, truncated: result.truncated };
  }

  // Save: rebuild the rows from the form, never from the earlier state.
  const count = Math.min(Number(formText(formData, "rowCount")) || 0, MAX_ROWS);
  const rows: ReviewRow[] = Array.from({ length: count }, (_, i) => ({
    include: formData.get(`row-${i}-include`) === "on",
    code: formText(formData, `row-${i}-code`),
    title: formText(formData, `row-${i}-title`),
    credits: formText(formData, `row-${i}-credits`),
    source: formText(formData, `row-${i}-source`),
    line: Number(formText(formData, `row-${i}-line`)) || 0,
    duplicateOf: formText(formData, `row-${i}-duplicateOf`) || null,
  }));
  const review = {
    phase: "review" as const,
    text,
    termId,
    rows,
    unrecognised: prev?.phase === "review" ? prev.unrecognised : [],
    truncated: prev?.phase === "review" ? prev.truncated : false,
  };

  const chosen = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.include);
  if (chosen.length === 0) return { ...review, error: "Tick at least one course to add." };

  const rowErrors: NonNullable<Extract<CourseListState, { phase: "review" }>["rowErrors"]> = {};
  const inputs = [];
  for (const { r, i } of chosen) {
    const parsed = CourseSchema.safeParse({ title: r.title, code: r.code, description: "", credits: r.credits, status: "ACTIVE", termId });
    if (parsed.success) inputs.push(parsed.data);
    else {
      const fe = z.flattenError(parsed.error).fieldErrors;
      rowErrors[i] = { title: fe.title, code: fe.code, credits: fe.credits };
    }
  }
  if (Object.keys(rowErrors).length > 0) return { ...review, error: "Please fix the highlighted rows.", rowErrors };

  try {
    const result = await createCourses(user.id, inputs);
    if (!result.ok) return { ...review, error: NOT_FOUND["term-not-found"] };
  } catch (error) {
    console.error("createCourses failed", error);
    return { ...review, error: "Could not add the courses. Please try again." };
  }
  queueInboxRecalculation(user.id, "COURSES_CHANGED");
  revalidatePath("/", "layout");
  redirect(safeSetupReturn(formText(formData, "returnTo")) ?? "/academic");
}
