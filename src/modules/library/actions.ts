"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { LIBRARY_MAX_FILE_BYTES } from "@/lib/resources";
import type { UploadProblem } from "@/modules/files/service";
import { createFileResource, queueReading, retryReading, saveSourceFileToLibrary, updateFileDetails } from "./files";
import { FileDetailsSchema, LinkTargetSchema, QuickCaptureSchema, RESOURCE_FIELDS, ResourceFormSchema, type LinkTarget } from "./schema";
import { createResource, deleteResource, linkResource, unlinkResource, updateResource } from "./service";

export type LibraryFormState = FormState;
export type QuickCaptureState = FormState<{ id: string; title: string; type: string }>;

const TARGET_GONE = "One of the places you chose to link it to was not found. Please check the list and try again.";

const ENTRY_GONE = "The journal entry this note was for was not found, or one of the places you chose to link it to. Please check and try again.";
const ID = /^[A-Za-z0-9]{1,64}$/;

// Only these pages may be returned to after saving; anything else goes to the entry itself.
const RETURN_TO = /^\/(learn|academic\/courses)\/[A-Za-z0-9]{1,64}$/;

export async function saveResourceAction(_prev: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const rawLinks = formData.getAll("link").filter((v): v is string => typeof v === "string");
  const values = { ...formValues(formData, RESOURCE_FIELDS), links: rawLinks.join(",") };

  const targets: LinkTarget[] = [];
  for (const raw of rawLinks) {
    const t = LinkTargetSchema.safeParse(raw);
    if (!t.success) return { ...fail(TARGET_GONE), values };
    targets.push(t.data);
  }
  if (values.type === "FILE") return saveFile(user.id, id, formData, values, targets);

  const parsed = ResourceFormSchema.safeParse(values);
  if (!parsed.success) return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };

  // A note written from a journal entry's page is attached to that entry (H4).
  const activityId = id ? "" : formText(formData, "activityId");
  if (activityId && !ID.test(activityId)) return { ...fail(ENTRY_GONE), values };

  let resourceId: string;
  try {
    // Links are chosen when adding; on the edit page they are managed on the entry's page.
    const result = id ? await updateResource(user.id, id, parsed.data) : await createResource(user.id, parsed.data, targets, { activityId: activityId || undefined });
    if (!result.ok) return { ...fail(result.reason === "not-found" ? "That Library entry was not found." : activityId ? ENTRY_GONE : TARGET_GONE), values };
    resourceId = result.id;
  } catch (error) {
    console.error("saveResource failed", error);
    return { ...fail("Could not save it to your Library. Please try again."), values };
  }
  revalidatePath("/", "layout");
  if (activityId) redirect(`/journal/${activityId}`);
  const returnTo = formText(formData, "returnTo");
  redirect(!id && RETURN_TO.test(returnTo) ? returnTo : `/library/${resourceId}`);
}

const FILE_PROBLEMS: Record<UploadProblem, string> = {
  missing: "Choose a file to upload.",
  "too-large": "That file is larger than 20 MB.",
  "wrong-type": "Use a PDF, Word (.docx), PNG, JPEG, WebP, plain text (.txt) or Markdown (.md) file.",
  unreadable: "That image couldn't be opened. It may be damaged; try exporting it again.",
};

/** Upload a new file, or rename / describe an existing one (the file itself can't be replaced). */
async function saveFile(userId: string, id: string, formData: FormData, values: Record<string, string>, targets: LinkTarget[]): Promise<LibraryFormState> {
  const details = FileDetailsSchema.safeParse(values);
  if (!details.success) return { ...fail(id ? "Please fix the highlighted fields." : "Please fix the highlighted fields, then choose the file again.", z.flattenError(details.error).fieldErrors), values };
  let resourceId = id;
  try {
    if (id) {
      if (!(await updateFileDetails(userId, id, details.data))) return { ...fail("That Library entry was not found."), values };
    } else {
      const file = formData.get("file");
      if (!(file instanceof File) || file.size === 0) return { ...fail(FILE_PROBLEMS.missing, { file: [FILE_PROBLEMS.missing] }), values };
      if (file.size > LIBRARY_MAX_FILE_BYTES) return { ...fail(FILE_PROBLEMS["too-large"], { file: [FILE_PROBLEMS["too-large"]] }), values };
      const result = await createFileResource(userId, { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name }, details.data, targets);
      if (!result.ok) {
        if (result.reason === "target-not-found") return { ...fail(TARGET_GONE), values };
        return { ...fail(FILE_PROBLEMS[result.reason], { file: [FILE_PROBLEMS[result.reason]] }), values };
      }
      resourceId = result.id;
      if (result.reading) queueReading(userId, result.id);
    }
  } catch (error) {
    console.error("saveFile failed", error);
    return { ...fail("Could not save the file. Please try again."), values };
  }
  revalidatePath("/", "layout");
  const returnTo = formText(formData, "returnTo");
  redirect(!id && RETURN_TO.test(returnTo) ? returnTo : `/library/${resourceId}`);
}

/** "Try again" after reading a file's text failed. The file is untouched either way. */
export async function retryReadingAction(formData: FormData) {
  const user = await requireUser();
  const id = formText(formData, "id");
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) redirect("/library");
  if (await retryReading(user.id, id)) queueReading(user.id, id);
  revalidatePath("/", "layout");
  redirect(`/library/${id}`);
}

/** Saves an Inbox announcement's file to the Library and opens the new entry. */
export async function saveSourceFileAction(formData: FormData) {
  const user = await requireUser();
  const result = await saveSourceFileToLibrary(user.id, formText(formData, "sourceFileId"));
  if (!result.ok) redirect("/inbox");
  if (result.reading) queueReading(user.id, result.id);
  revalidatePath("/", "layout");
  redirect(`/library/${result.id}`);
}

export async function deleteResourceAction(formData: FormData) {
  const user = await requireUser();
  await deleteResource(user.id, formText(formData, "id"));
  revalidatePath("/", "layout");
  redirect("/library");
}

export async function linkResourceAction(_prev: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const target = LinkTargetSchema.safeParse(formText(formData, "target"));
  if (!target.success) return fail("Choose where to link it.", { target: ["Choose where to link it."] });
  try {
    const result = await linkResource(user.id, formText(formData, "resourceId"), target.data);
    if (!result.ok) return fail(result.reason === "not-found" ? "That Library entry was not found." : TARGET_GONE);
  } catch (error) {
    console.error("linkResource failed", error);
    return fail("Could not link it. Please try again.");
  }
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function unlinkResourceAction(formData: FormData) {
  const user = await requireUser();
  const resourceId = await unlinkResource(user.id, formText(formData, "linkId"));
  revalidatePath("/", "layout");
  redirect(resourceId ? `/library/${resourceId}` : "/library");
}

/** Quick Capture on the dashboard (L6): saves straight to the Library and stays on the page. */
export async function quickCaptureAction(_prev: QuickCaptureState, formData: FormData): Promise<QuickCaptureState> {
  const user = await requireUser();
  const values = { text: formText(formData, "text") };
  const parsed = QuickCaptureSchema.safeParse(values.text);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Please check what you typed.";
    return { ...fail(message, { text: [message] }), values };
  }
  try {
    const result = await createResource(user.id, parsed.data);
    if (!result.ok) return { ...fail("Could not save it to your Library. Please try again."), values };
    revalidatePath("/", "layout");
    return { ok: true, data: { id: result.id, title: parsed.data.title, type: parsed.data.type } };
  } catch (error) {
    console.error("quickCapture failed", error);
    return { ...fail("Could not save it to your Library. Please try again."), values };
  }
}
