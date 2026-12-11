"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";
import { ASSIGNMENT_FIELDS, AssignmentStatusSchema, assignmentSchema } from "./schema";
import { createAssignment, deleteAssignment, setAssignmentStatus, updateAssignment } from "./service";

export type AssignmentFormState = FormState;

const NOT_FOUND = {
  "not-found": "That assignment was not found.",
  "course-not-found": "That course was not found.",
} as const;

export async function saveAssignmentAction(_prev: AssignmentFormState, formData: FormData): Promise<AssignmentFormState> {
  const user = await requireUser();
  const { timezone } = await getProfile(user.id);
  const id = formText(formData, "id");
  const values = formValues(formData, ASSIGNMENT_FIELDS);
  const parsed = assignmentSchema(timezone).safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    const result = id ? await updateAssignment(user.id, id, parsed.data) : await createAssignment(user.id, parsed.data);
    if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
  } catch (error) {
    console.error("saveAssignment failed", error);
    return { ...fail("Could not save the assignment. Please try again."), values };
  }

  revalidatePath("/", "layout");
  if (id) redirect(`/academic/courses/${parsed.data.courseId}`);
  return { ok: true, data: undefined };
}

// Plain form actions (no useActionState): they change one thing and the page
// re-renders with the new state. `returnTo` is checked so it can only be a
// path inside the Academic Hub, never an outside URL.
function safeReturnPath(value: string) {
  return value.startsWith("/academic") && !value.startsWith("//") ? value : "/academic/deadlines";
}

export async function setAssignmentStatusAction(formData: FormData) {
  const user = await requireUser();
  const parsed = AssignmentStatusSchema.safeParse({ id: formText(formData, "id"), status: formText(formData, "status") });
  if (parsed.success) await setAssignmentStatus(user.id, parsed.data.id, parsed.data.status);
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}

export async function deleteAssignmentAction(formData: FormData) {
  const user = await requireUser();
  await deleteAssignment(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}
