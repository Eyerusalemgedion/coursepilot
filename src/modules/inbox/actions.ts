"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { parseDateOnly, toDateTimeLocalValue } from "@/lib/dates";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";
import { CategorySchema, CourseLinkSchema, FlagSchema, IdSchema, PASTE_FIELDS, PasteSchema, RelevanceSchema } from "./schema";
import {
  addPastedAnnouncement,
  deleteAnnouncement,
  linkCourse,
  markChangesNoticed,
  setCategory,
  setRead,
  setRelevance,
  setSaved,
  unlinkCourse,
} from "./service";
import { acceptSuggestion, AcceptSchema, dismissSuggestion } from "./suggestions";

export type PasteFormState = FormState<{ id: string; title: string }>;

export async function addAnnouncementAction(_prev: PasteFormState, formData: FormData): Promise<PasteFormState> {
  const user = await requireUser();
  const values = formValues(formData, PASTE_FIELDS);
  const parsed = PasteSchema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }
  try {
    const { timezone } = await getProfile(user.id);
    const today = parseDateOnly(toDateTimeLocalValue(new Date(), timezone).slice(0, 10))!;
    const result = await addPastedAnnouncement(user.id, parsed.data, today);
    if (!result.ok) return { ...fail("You already added this announcement, so it wasn't added again."), values };
    revalidatePath("/", "layout");
    return { ok: true, data: result.data };
  } catch (error) {
    console.error("addPastedAnnouncement failed", error);
    return { ...fail("Could not add the announcement. Please try again."), values };
  }
}

// Return targets are limited to the inbox pages.
function back(formData: FormData) {
  const value = formText(formData, "returnTo");
  revalidatePath("/", "layout");
  // Back to the Inbox page it came from, or to the Suggestions page (ADR-044).
  redirect(/^\/inbox(\/[A-Za-z0-9]+)?(\?[^\s]*)?$/.test(value) || value === "/suggestions" ? value : "/inbox");
}

export async function setReadAction(formData: FormData) {
  const user = await requireUser();
  const parsed = FlagSchema.safeParse({ id: formText(formData, "id"), on: formText(formData, "on") });
  if (parsed.success) await setRead(user.id, parsed.data.id, parsed.data.on);
  back(formData);
}

export async function setSavedAction(formData: FormData) {
  const user = await requireUser();
  const parsed = FlagSchema.safeParse({ id: formText(formData, "id"), on: formText(formData, "on") });
  if (parsed.success) await setSaved(user.id, parsed.data.id, parsed.data.on);
  back(formData);
}

export async function setRelevanceAction(formData: FormData) {
  const user = await requireUser();
  const parsed = RelevanceSchema.safeParse({ id: formText(formData, "id"), relevance: formText(formData, "relevance") });
  if (parsed.success) await setRelevance(user.id, parsed.data.id, parsed.data.relevance);
  back(formData);
}

export async function setCategoryAction(formData: FormData) {
  const user = await requireUser();
  const parsed = CategorySchema.safeParse({ id: formText(formData, "id"), category: formText(formData, "category") });
  if (parsed.success) await setCategory(user.id, parsed.data.id, parsed.data.category);
  back(formData);
}

export async function linkCourseAction(formData: FormData) {
  const user = await requireUser();
  const parsed = CourseLinkSchema.safeParse({ id: formText(formData, "id"), courseId: formText(formData, "courseId") });
  if (parsed.success) await linkCourse(user.id, parsed.data.id, parsed.data.courseId);
  back(formData);
}

export async function unlinkCourseAction(formData: FormData) {
  const user = await requireUser();
  const parsed = CourseLinkSchema.safeParse({ id: formText(formData, "id"), courseId: formText(formData, "courseId") });
  if (parsed.success) await unlinkCourse(user.id, parsed.data.id, parsed.data.courseId);
  back(formData);
}

export async function deleteAnnouncementAction(formData: FormData) {
  const user = await requireUser();
  const parsed = IdSchema.safeParse({ id: formText(formData, "id") });
  if (parsed.success) await deleteAnnouncement(user.id, parsed.data.id);
  revalidatePath("/", "layout");
  redirect("/inbox");
}

export type AcceptFormState = FormState<{ href: string; type: string }>;

const ACCEPT_FIELDS = ["id", "addAs", "title", "courseId", "date", "time"] as const;

export async function acceptSuggestionAction(_prev: AcceptFormState, formData: FormData): Promise<AcceptFormState> {
  const user = await requireUser();
  const values = formValues(formData, ACCEPT_FIELDS);
  const parsed = AcceptSchema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }
  try {
    const { timezone } = await getProfile(user.id);
    const result = await acceptSuggestion(user.id, parsed.data, timezone);
    if (!result.ok) return { ...fail(result.error, result.fieldErrors), values };
    revalidatePath("/", "layout");
    return { ok: true, data: { href: result.data.href, type: result.data.type } };
  } catch (error) {
    console.error("acceptSuggestion failed", error);
    return { ...fail("Could not add it. Please try again."), values };
  }
}

export async function dismissSuggestionAction(formData: FormData) {
  const user = await requireUser();
  const parsed = IdSchema.safeParse({ id: formText(formData, "id") });
  if (parsed.success) await dismissSuggestion(user.id, parsed.data.id);
  back(formData);
}

export async function markChangesNoticedAction(formData: FormData) {
  const user = await requireUser();
  await markChangesNoticed(user.id);
  back(formData);
}
