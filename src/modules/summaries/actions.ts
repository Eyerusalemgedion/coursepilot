"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { ResourceIdSchema, summarizeFailureMessage } from "./schema";
import { deleteSummary, summarizeResource } from "./service";

export type SummaryActionState = ActionResult<string> | undefined;

/** One action for the card, so its message is always about the last button pressed. */
export async function summaryAction(prev: SummaryActionState, formData: FormData): Promise<ActionResult<string>> {
  return formData.get("intent") === "delete" ? deleteSummaryAction(prev, formData) : summarizeResourceAction(prev, formData);
}

/** "Summarize with AI" / "Regenerate" on a Library entry. */
async function summarizeResourceAction(_prev: SummaryActionState, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const id = ResourceIdSchema.safeParse(formData.get("id"));
  if (!id.success) return fail(summarizeFailureMessage("not-found"));
  try {
    const result = await summarizeResource(user.id, id.data);
    revalidatePath(`/library/${id.data}`);
    revalidatePath("/settings");
    if (!result.ok) return fail(summarizeFailureMessage(result.reason));
    const left = result.dropped > 0 ? ` ${result.dropped} ${result.dropped === 1 ? "point was" : "points were"} left out because ${result.dropped === 1 ? "its quote wasn't" : "their quotes weren't"} found in your text.` : "";
    return { ok: true, data: `Summary saved.${left}` };
  } catch (error) {
    console.error("summarizeResource failed", error);
    return fail(summarizeFailureMessage("provider_error"));
  }
}

async function deleteSummaryAction(_prev: SummaryActionState, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const id = ResourceIdSchema.safeParse(formData.get("id"));
  if (!id.success) return fail(summarizeFailureMessage("not-found"));
  try {
    await deleteSummary(user.id, id.data);
  } catch (error) {
    console.error("deleteSummary failed", error);
    return fail("Could not delete the summary. Please try again.");
  }
  revalidatePath(`/library/${id.data}`);
  return { ok: true, data: "Summary deleted." };
}
