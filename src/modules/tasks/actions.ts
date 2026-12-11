"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";
import { TASK_FIELDS, TaskDoneSchema, taskSchema } from "./schema";
import { createTask, deleteTask, setTaskDone, updateTask } from "./service";

export type TaskFormState = FormState;

const NOT_FOUND = {
  "not-found": "That task was not found.",
  "course-not-found": "That course was not found. Please choose another.",
} as const;

export async function saveTaskAction(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const user = await requireUser();
  const { timezone } = await getProfile(user.id);
  const id = formText(formData, "id");
  const values = formValues(formData, TASK_FIELDS);
  const parsed = taskSchema(timezone).safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    const result = id ? await updateTask(user.id, id, parsed.data) : await createTask(user.id, parsed.data);
    if (!result.ok) return { ...fail(NOT_FOUND[result.reason]), values };
  } catch (error) {
    console.error("saveTask failed", error);
    return { ...fail("Could not save. Please try again."), values };
  }

  revalidatePath("/", "layout");
  if (id) redirect("/tasks");
  return { ok: true, data: undefined };
}

// Only paths inside the app's task pages or dashboard are accepted as a return target.
function safeReturnPath(value: string) {
  return /^\/(tasks|dashboard)(\/|\?|$)/.test(value) ? value : "/tasks";
}

export async function setTaskDoneAction(formData: FormData) {
  const user = await requireUser();
  const parsed = TaskDoneSchema.safeParse({ id: formText(formData, "id"), done: formText(formData, "done") });
  if (parsed.success) await setTaskDone(user.id, parsed.data.id, parsed.data.done);
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}

export async function deleteTaskAction(formData: FormData) {
  const user = await requireUser();
  await deleteTask(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}
