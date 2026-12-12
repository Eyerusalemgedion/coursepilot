"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";
import { REMINDER_FIELDS, reminderSchema, SNOOZE_OPTIONS } from "./schema";
import { createReminder, deleteReminder, dismissReminder, snoozeReminder } from "./service";

export type ReminderFormState = FormState;

const REASONS = {
  "not-found": "That item was not found.",
  "no-date": "This item has no date yet, so choose a specific time instead.",
  "in-past": "That time has already passed. Choose a later one.",
} as const;

export async function createReminderAction(_prev: ReminderFormState, formData: FormData): Promise<ReminderFormState> {
  const user = await requireUser();
  const { timezone } = await getProfile(user.id);
  const values = formValues(formData, REMINDER_FIELDS);
  const parsed = reminderSchema(timezone).safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors as Record<string, string[]>), values };
  }
  try {
    const result = await createReminder(user.id, parsed.data);
    if (!result.ok) return { ...fail(REASONS[result.reason]), values };
  } catch (error) {
    console.error("createReminder failed", error);
    return { ...fail("Could not set the reminder. Please try again."), values };
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// Return targets are limited to the app's own pages.
function safeReturnPath(value: string) {
  return /^\/(reminders|dashboard|tasks|academic|fees)(\/|\?|$)/.test(value) ? value : "/reminders";
}

export async function dismissReminderAction(formData: FormData) {
  const user = await requireUser();
  await dismissReminder(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}

export async function snoozeReminderAction(formData: FormData) {
  const user = await requireUser();
  const key = formText(formData, "snooze");
  const minutes = key in SNOOZE_OPTIONS ? SNOOZE_OPTIONS[key as keyof typeof SNOOZE_OPTIONS] : null;
  if (minutes) await snoozeReminder(user.id, formText(formData, "id"), minutes);
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}

export async function deleteReminderAction(formData: FormData) {
  const user = await requireUser();
  await deleteReminder(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect(safeReturnPath(formText(formData, "returnTo")));
}
