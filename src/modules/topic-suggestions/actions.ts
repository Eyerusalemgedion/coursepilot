"use server";

import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/lib/action-result";
import { formText } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { ResourceInputSchema, ScopeInputSchema, topicSuggestFailureMessage, topicSuggestSuccessMessage } from "./schema";
import { suggestTopicLinks, suggestTopics } from "./service";

// "Suggest topics" (space or course page) and "Find matching topics" (Library
// entry page), A4. Only IDs come from the form; the service checks they are
// the signed-in student's.

export type TopicSuggestState = ActionResult<string> | undefined;

export async function suggestTopicsAction(_prev: TopicSuggestState, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const scope = ScopeInputSchema.safeParse({ kind: formText(formData, "kind"), id: formText(formData, "id") });
  if (!scope.success) return fail(topicSuggestFailureMessage("not-found", "space"));
  const what = scope.data.kind === "space" ? "space" : "course";
  try {
    const r = await suggestTopics(user.id, scope.data);
    revalidatePath(scope.data.kind === "space" ? `/learn/${scope.data.id}` : `/academic/courses/${scope.data.id}`);
    revalidatePath("/", "layout");
    return r.ok ? { ok: true, data: topicSuggestSuccessMessage(r, "topics") } : fail(topicSuggestFailureMessage(r.reason, what));
  } catch (error) {
    console.error("suggestTopics failed", error);
    return fail(topicSuggestFailureMessage("provider_error", what));
  }
}

export async function suggestTopicLinksAction(_prev: TopicSuggestState, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const id = ResourceInputSchema.safeParse(formText(formData, "id"));
  if (!id.success) return fail(topicSuggestFailureMessage("not-found", "item"));
  try {
    const r = await suggestTopicLinks(user.id, id.data);
    revalidatePath(`/library/${id.data}`);
    revalidatePath("/", "layout");
    return r.ok ? { ok: true, data: topicSuggestSuccessMessage(r, "matches") } : fail(topicSuggestFailureMessage(r.reason, "item"));
  } catch (error) {
    console.error("suggestTopicLinks failed", error);
    return fail(topicSuggestFailureMessage("provider_error", "item"));
  }
}
