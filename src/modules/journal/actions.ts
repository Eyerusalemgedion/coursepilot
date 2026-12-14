"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText } from "@/lib/form-data";
import { LIBRARY_MAX_FILE_BYTES } from "@/lib/resources";
import { getProfile } from "@/modules/profile/service";
import { createFileResource, queueReading } from "@/modules/library/files";
import { requireUser } from "@/server/session";
import { reopenQuestion, resolveQuestion } from "./questions";
import { activityFormSchema, activityFormValues, ResolveQuestionSchema } from "./schema";
import { createActivity, deleteActivity, updateActivity } from "./service";

export type JournalFormState = FormState;

const TARGET_GONE = "One of the courses, spaces, topics or Library entries you chose was not found. Please check the form and try again.";
const ID = /^[A-Za-z0-9]{1,64}$/;

const FILE_PROBLEMS = {
  "too-large": "That file is larger than 20 MB.",
  "wrong-type": "Use a PDF, Word (.docx), PNG, JPEG, WebP, plain text (.txt) or Markdown (.md) file.",
  unreadable: "That image couldn't be opened. It may be damaged; try exporting it again.",
  missing: "Choose a file to upload.",
} as const;

/**
 * Adds or edits a journal entry. An optional "evidence" file is saved to the
 * Library first (with the usual upload checks), then linked to the entry, so
 * every file lives in one place (owner's decision, LEARNING_HISTORY.md §7).
 */
export async function saveActivityAction(_prev: JournalFormState, formData: FormData): Promise<JournalFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  if (id && !ID.test(id)) return fail("That journal entry was not found.");
  const raw = activityFormValues(formData);
  const values: Record<string, string> = {
    ...Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "string")),
    topicIds: raw.topicIds.join(","),
    resourceIds: raw.resourceIds.join(","),
    understanding: JSON.stringify(raw.understanding),
  };

  const profile = await getProfile(user.id);
  const parsed = activityFormSchema(profile.timezone).safeParse(raw);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return { ...fail("Please fix the highlighted fields.", fieldErrors), values };
  }
  const input = parsed.data;

  const file = formData.get("evidence");
  let uploadedId: string | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > LIBRARY_MAX_FILE_BYTES) return { ...fail(FILE_PROBLEMS["too-large"], { evidence: [FILE_PROBLEMS["too-large"]] }), values };
    try {
      const upload = await createFileResource(user.id, { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name }, { title: "", description: "" });
      if (!upload.ok) {
        const message = upload.reason === "target-not-found" ? TARGET_GONE : FILE_PROBLEMS[upload.reason];
        return { ...fail(message, { evidence: [message] }), values };
      }
      uploadedId = upload.id;
      if (upload.reading) queueReading(user.id, upload.id);
      input.resourceIds.push(upload.id);
      // From here on the file is in the Library; if the entry fails below, it stays there and is linked next time.
      values.resourceIds = input.resourceIds.join(",");
    } catch (error) {
      console.error("journal evidence upload failed", error);
      return { ...fail("Could not save the file. Please try again."), values };
    }
  }

  let activityId: string;
  try {
    const result = id ? await updateActivity(user.id, id, input) : await createActivity(user.id, input);
    if (!result.ok) {
      const message = result.reason === "not-found" ? "That journal entry was not found." : TARGET_GONE;
      return { ...fail(uploadedId ? `${message} Your file was saved to the Library and is ticked below.` : message), values };
    }
    activityId = result.id;
  } catch (error) {
    console.error("saveActivity failed", error);
    const message = "Could not save the entry. Please try again.";
    return { ...fail(uploadedId ? `${message} Your file was saved to the Library and is ticked below.` : message), values };
  }
  revalidatePath("/", "layout");
  redirect(`/journal/${activityId}`);
}

export async function deleteActivityAction(formData: FormData) {
  const user = await requireUser();
  const id = formText(formData, "id");
  if (ID.test(id)) await deleteActivity(user.id, id);
  revalidatePath("/", "layout");
  redirect("/journal");
}

/** Marks an entry's question resolved, optionally with the answer (H6). Stays on the page it came from. */
export async function resolveQuestionAction(_prev: JournalFormState, formData: FormData): Promise<JournalFormState> {
  const user = await requireUser();
  const values = { answer: formText(formData, "answer") };
  const parsed = ResolveQuestionSchema.safeParse({ id: formText(formData, "id"), answer: values.answer });
  if (!parsed.success) return { ...fail("Please fix the highlighted field.", z.flattenError(parsed.error).fieldErrors), values };
  if (!(await resolveQuestion(user.id, parsed.data.id, parsed.data.answer))) return { ...fail("That question was not found. It may have been removed from the entry."), values };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function reopenQuestionAction(formData: FormData) {
  const user = await requireUser();
  const id = formText(formData, "id");
  if (ID.test(id)) await reopenQuestion(user.id, id);
  revalidatePath("/", "layout");
}
