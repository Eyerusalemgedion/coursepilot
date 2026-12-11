"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";
import { ASSESSMENT_FIELDS, assessmentSchema, RESULT_FIELDS, ResultSchema } from "./schema";
import { createAssessment, deleteAssessment, deleteResult, getAssessment, saveResult, updateAssessment } from "./service";

export type AssessmentFormState = FormState;
export type ResultFormState = FormState;

const NOT_FOUND = {
  "not-found": "That exam or quiz was not found.",
  "course-not-found": "That course was not found.",
} as const;

export async function saveAssessmentAction(_prev: AssessmentFormState, formData: FormData): Promise<AssessmentFormState> {
  const user = await requireUser();
  const { timezone } = await getProfile(user.id);
  const id = formText(formData, "id");
  const values = formValues(formData, ASSESSMENT_FIELDS);
  const parsed = assessmentSchema(timezone).safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    const result = id ? await updateAssessment(user.id, id, parsed.data) : await createAssessment(user.id, parsed.data);
    if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
  } catch (error) {
    console.error("saveAssessment failed", error);
    return { ...fail("Could not save. Please try again."), values };
  }

  revalidatePath("/", "layout");
  if (id) redirect(`/academic/courses/${parsed.data.courseId}`);
  return { ok: true, data: undefined };
}

export async function deleteAssessmentAction(formData: FormData) {
  const user = await requireUser();
  const assessment = await getAssessment(user.id, formText(formData, "id"));
  if (assessment) await deleteAssessment(user.id, assessment.id);
  revalidatePath("/", "layout");
  redirect(assessment ? `/academic/courses/${assessment.course.id}` : "/academic");
}

export async function saveResultAction(_prev: ResultFormState, formData: FormData): Promise<ResultFormState> {
  const user = await requireUser();
  const values = formValues(formData, RESULT_FIELDS);
  const parsed = ResultSchema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    if (!(await saveResult(user.id, parsed.data))) return { ...fail(NOT_FOUND["not-found"]), values };
  } catch (error) {
    console.error("saveResult failed", error);
    return { ...fail("Could not save the result. Please try again."), values };
  }

  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function deleteResultAction(formData: FormData) {
  const user = await requireUser();
  const id = formText(formData, "assessmentId");
  await deleteResult(user.id, id);
  revalidatePath("/", "layout");
  redirect(`/academic/assessments/${encodeURIComponent(id)}/edit`);
}
