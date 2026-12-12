"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { GOAL_FIELDS, GoalSchema, GoalStatusSchema, SPACE_FIELDS, SpaceSchema, TOPIC_FIELDS, TopicSchema, UnderstandingSchema } from "./schema";
import { linkCourse, unlinkCourse } from "./links";
import { addTopic, deleteTopic, renameTopic, scopePath, setUnderstanding, type TopicScope } from "./topics";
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

const TOPIC_REASONS = {
  "not-found": "That topic, Learning Space or course was not found.",
  "parent-not-found": "That parent topic was not found. Subtopics can only go under a main topic here.",
  "duplicate-name": "There is already a topic with this name here.",
} as const;

/** The outline a form belongs to. Only the kind is checked here; the service checks ownership. */
function scopeFrom(formData: FormData): TopicScope | null {
  const kind = formText(formData, "scopeKind");
  const id = formText(formData, "scopeId");
  if (!id || (kind !== "space" && kind !== "course")) return null;
  return { kind, id };
}

export async function addTopicAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const values = formValues(formData, TOPIC_FIELDS);
  const parsed = TopicSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const scope = scopeFrom(formData);
    if (!scope) return { ...fail(TOPIC_REASONS["not-found"]), values };
    const result = await addTopic(user.id, scope, parsed.data);
    if (!result.ok) {
      const message = TOPIC_REASONS[result.reason];
      return { ...fail(message, result.reason === "duplicate-name" ? { name: [message] } : undefined), values };
    }
  } catch (error) {
    console.error("addTopic failed", error);
    return { ...fail("Could not add the topic. Please try again."), values };
  }
  revalidatePath("/", "layout");
  // Keep the chosen parent so several subtopics can be added in a row.
  return { ok: true, data: undefined, values: { name: "", parentId: values.parentId } };
}

export async function renameTopicAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const values = { name: formText(formData, "name") };
  const parsed = TopicSchema.pick({ name: true }).safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  try {
    const result = await renameTopic(user.id, formText(formData, "id"), parsed.data.name);
    if (!result.ok) {
      const message = TOPIC_REASONS[result.reason];
      return { ...fail(message, result.reason === "duplicate-name" ? { name: [message] } : undefined), values };
    }
  } catch (error) {
    console.error("renameTopic failed", error);
    return { ...fail("Could not rename the topic. Please try again."), values };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function setUnderstandingAction(formData: FormData) {
  const user = await requireUser();
  const level = UnderstandingSchema.safeParse(formText(formData, "understanding"));
  if (!level.success) return;
  await setUnderstanding(user.id, formText(formData, "id"), level.data);
  revalidatePath("/", "layout");
}

export async function deleteTopicAction(formData: FormData) {
  const user = await requireUser();
  const result = await deleteTopic(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(result.ok ? scopePath(result.scope) : "/learn");
}

export async function linkCourseAction(_prev: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser();
  const courseId = formText(formData, "courseId");
  if (!courseId) return fail("Choose a course first.", { courseId: ["Choose a course first."] });
  try {
    const result = await linkCourse(user.id, formText(formData, "spaceId"), courseId);
    if (!result.ok) return fail(result.reason === "not-found" ? SPACE_REASONS["not-found"] : "That course was not found. Please choose another.");
  } catch (error) {
    console.error("linkCourse failed", error);
    return fail("Could not link the course. Please try again.");
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Unlink from either side; `returnTo` picks which page to go back to. */
export async function unlinkCourseAction(formData: FormData) {
  const user = await requireUser();
  const spaceId = formText(formData, "spaceId");
  const courseId = formText(formData, "courseId");
  await unlinkCourse(user.id, spaceId, courseId);
  revalidatePath("/", "layout");
  const back = formText(formData, "returnTo") === "course" ? `/academic/courses/${courseId}` : `/learn/${spaceId}`;
  redirect(safeId(spaceId) && safeId(courseId) ? back : "/learn");
}
