"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { formText } from "@/lib/form-data";
import { ACCEPT_FAILURE_MESSAGES, AcceptEditSchema, SuggestionIdSchema, SuggestionIdsSchema } from "./schema";
import { acceptSuggestion, acceptSuggestions, dismissSuggestions, undoSuggestion } from "./service";

// Server actions for the Suggestions page (A3, ADR-044). Each takes only IDs
// (and a topic name) from the form; the service checks they are the signed-in
// student's own suggestions.

// Success redirects back to the page (the card leaves the list); only failures come back as state.
export type SuggestionActionState = (ActionResult<undefined> & { values?: Record<string, string> }) | undefined;

function refresh() {
  revalidatePath("/", "layout");
}

/** Pages a decision may return to: the Suggestions page, or the page that shows it in context (A4, and the assistant chat in A5). */
function returnTo(formData: FormData): string {
  const v = formText(formData, "returnTo");
  return /^\/(learn|academic\/courses|library|assistant)\/[A-Za-z0-9]{1,64}$/.test(v) ? v : "/suggestions";
}

/** Accept or dismiss one AI suggestion from its card. */
export async function decideSuggestionAction(_prev: SuggestionActionState, formData: FormData): Promise<NonNullable<SuggestionActionState>> {
  const user = await requireUser();
  const intent = formText(formData, "intent");
  const rawName = formData.get("name");
  const values = typeof rawName === "string" ? { name: rawName } : undefined;

  if (intent === "dismiss") {
    const id = SuggestionIdSchema.safeParse(formText(formData, "id"));
    if (!id.success) return fail(ACCEPT_FAILURE_MESSAGES["not-found"]);
    const n = await dismissSuggestions(user.id, [id.data]);
    refresh();
    if (n !== 1) return fail(ACCEPT_FAILURE_MESSAGES["not-found"]);
    // The card leaves the list, so the result is shown at the top of the page.
    const back = returnTo(formData);
    redirect(back === "/suggestions" ? "/suggestions?done=dismissed" : back);
  }

  const parsed = AcceptEditSchema.safeParse({ id: formText(formData, "id"), name: typeof rawName === "string" ? rawName : undefined });
  if (!parsed.success) {
    const errors = parsed.error.issues.filter((i) => i.path[0] === "name").map((i) => i.message);
    return { ...fail(errors[0] ?? ACCEPT_FAILURE_MESSAGES["not-found"], errors.length ? { name: errors } : undefined), values };
  }
  let r: Awaited<ReturnType<typeof acceptSuggestion>>;
  try {
    r = await acceptSuggestion(user.id, parsed.data.id, { name: parsed.data.name });
  } catch (error) {
    console.error("acceptSuggestion failed", error);
    refresh();
    return { ...fail("Could not do it. Nothing was changed; please try again."), values };
  }
  refresh();
  if (!r.ok) return { ...fail(ACCEPT_FAILURE_MESSAGES[r.reason], r.reason === "duplicate-name" ? { name: [ACCEPT_FAILURE_MESSAGES[r.reason]] } : undefined), values };
  const back = returnTo(formData);
  redirect(back === "/suggestions" ? "/suggestions?done=accepted" : back);
}

/**
 * "Accept selected" / "Dismiss selected". Handled cards leave the list (maybe
 * the whole list), so the counts go back to the page in the address and the
 * page writes the message (BATCH_MESSAGE in schema.ts).
 */
export async function batchSuggestionsAction(_prev: ActionResult<string> | undefined, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const ids = SuggestionIdsSchema.safeParse(formData.getAll("ids").map(String));
  if (!ids.success) return fail("Select at least one suggestion first.");
  let query: string;
  try {
    if (formText(formData, "intent") === "dismiss") {
      query = `done=batch&dismissed=${await dismissSuggestions(user.id, ids.data)}`;
    } else {
      const r = await acceptSuggestions(user.id, ids.data);
      query = `done=batch&accepted=${r.accepted}&failed=${r.failed}&review=${r.needsReview}`;
    }
  } catch (error) {
    console.error("batch suggestions failed", error);
    refresh();
    return fail("Something went wrong part-way. Check the list: anything still shown wasn't done.");
  }
  refresh();
  redirect(`/suggestions?${query}`);
}

/** Undo on an item under "Done by AI". */
export async function undoSuggestionAction(_prev: ActionResult<string> | undefined, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const id = SuggestionIdSchema.safeParse(formText(formData, "id"));
  if (!id.success) return fail("That change can't be undone.");
  const ok = await undoSuggestion(user.id, id.data);
  refresh();
  return ok ? { ok: true, data: "Undone. The link was removed." } : fail("That change can't be undone (it may already be undone).");
}
