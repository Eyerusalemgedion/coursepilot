"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { fail, type FormState } from "@/lib/action-result";
import { formText, formValues } from "@/lib/form-data";
import { safeSetupReturn } from "@/lib/setup";
import { queueInboxRecalculation } from "@/modules/inbox/recalculate";
import { requireUser } from "@/server/session";
import { TERM_FIELDS, TermSchema } from "./schema";
import { createTerm, deleteTerm, updateTerm } from "./service";

export type TermFormState = FormState;

// Create (no id) or update (id from a hidden field). The id is never trusted:
// the service only matches rows owned by the signed-in user.
export async function saveTermAction(_prev: TermFormState, formData: FormData): Promise<TermFormState> {
  const user = await requireUser();
  const id = formText(formData, "id");
  const values = formValues(formData, TERM_FIELDS);
  const parsed = TermSchema.safeParse(values);
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    const result = id ? await updateTerm(user.id, id, parsed.data) : await createTerm(user.id, parsed.data);
    if (!result.ok) {
      const message = result.reason === "year-not-found" ? "That academic year was not found." : "That term was not found.";
      return { ...fail(message), values };
    }
  } catch (error) {
    console.error("saveTerm failed", error);
    return { ...fail("Could not save the term. Please try again."), values };
  }

  queueInboxRecalculation(user.id, "TERMS_CHANGED");
  revalidatePath("/academic", "layout");
  const setupNext = safeSetupReturn(formText(formData, "returnTo"));
  if (setupNext) {
    revalidatePath("/", "layout");
    redirect(setupNext);
  }
  if (id) redirect("/academic");
  return { ok: true, data: undefined };
}

export async function deleteTermAction(formData: FormData) {
  const user = await requireUser();
  await deleteTerm(user.id, formText(formData, "id"));
  queueInboxRecalculation(user.id, "TERMS_CHANGED");
  revalidatePath("/academic", "layout");
  redirect("/academic");
}
