"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { GOAL_FIELDS, GoalSchema, GoalStatusSchema, SPACE_FIELDS, SpaceSchema } from "./schema";
import { addGoal, deleteGoal, deleteSpace, setGoalStatus, setSpaceArchived, updateGoal, updateSpace, createSpace } from "./service";

export type LearningFormState = FormState;

const SPACE_REASONS = {
  "not-found": "That Learning Space was not found.",
  "duplicate-title": "You already have a Learning Space with this name.",
} as const;

// IDs that came back from the page are only used in a redirect after the
// service has confirmed ownership, and only if they look like our IDs.
const safeId = (id: string) => /^[A-Za-z0-9]{1,64}$/.test(id);

export async function saveSpaceAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const values = formValues(formData, SPACE_FIELDS);
  const parsed = SpaceSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  let spaceId: string;
  try {
    const result = id ? await updateSpace(user.id, id, parsed.data) : await createSpace(user.id, parsed.data);
    if (!result.ok) {
      const message = SPACE_REASONS[result.reason];
      return { ...fail(message, result.reason === "duplicate-title" ? { title: [message] } : undefined), values };
    }
    spaceId = result.id;
  } catch (error) {
    console.error("saveSpace failed", error);
    return { ...fail("Could not save the Learning Space. Please try again."), values };
  }
  revalidatePath("/", "layout");
  redirect(`/learn/${spaceId}`);
}

export async function archiveSpaceAction(formData: FormData) {
  const user = await requireUser();
  const id = formText(formData, "id");
  const archived = formText(formData, "archived") === "true";
  const changed = await setSpaceArchived(user.id, id, archived);
  revalidatePath("/", "layout");
  redirect(changed && safeId(id) ? `/learn/${id}` : "/learn");
}

export async function deleteSpaceAction(formData: FormData) {
  const user = await requireUser();
  await deleteSpace(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect("/learn");
}

export async function addGoalAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const values = formValues(formData, GOAL_FIELDS);
  const parsed = GoalSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const result = await addGoal(user.id, formText(formData, "spaceId"), parsed.data);
    if (!result.ok) return { ...fail(SPACE_REASONS["not-found"]), values };
  } catch (error) {
    console.error("addGoal failed", error);
    return { ...fail("Could not add the goal. Please try again."), values };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function updateGoalAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const values = formValues(formData, GOAL_FIELDS);
  const parsed = GoalSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const result = await updateGoal(user.id, formText(formData, "id"), parsed.data);
    if (!result.ok) return { ...fail("That goal was not found."), values };
  } catch (error) {
    console.error("updateGoal failed", error);
    return { ...fail("Could not save the goal. Please try again."), values };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setGoalStatusAction(formData: FormData) {
  const user = await requireUser();
  const status = GoalStatusSchema.safeParse(formText(formData, "status"));
  if (!status.success) return;
  const result = await setGoalStatus(user.id, formText(formData, "id"), status.data);
  revalidatePath("/", "layout");
  if (result.ok) redirect(`/learn/${result.spaceId}`);
}

export async function deleteGoalAction(formData: FormData) {
  const user = await requireUser();
  const result = await deleteGoal(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(result.ok ? `/learn/${result.spaceId}` : "/learn");
}
