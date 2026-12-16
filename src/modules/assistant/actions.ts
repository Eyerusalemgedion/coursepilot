"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, type FormState } from "@/lib/action-result";
import { formText } from "@/lib/form-data";
import { requireUser } from "@/server/session";
import { askFailureMessage, AskSchema, ConversationIdSchema } from "./schema";
import { askAssistant, deleteConversation } from "./service";

// "Ask my history" (A5). The question and an optional conversation ID come
// from the form; the service checks the conversation is the student's.

export async function askAction(_prev: FormState, formData: FormData): Promise<NonNullable<FormState>> {
  const user = await requireUser();
  const question = formText(formData, "question");
  const values = { question };
  const parsed = AskSchema.safeParse({ question, conversationId: formText(formData, "conversationId") });
  if (!parsed.success) {
    const errors = parsed.error.issues.filter((i) => i.path[0] === "question").map((i) => i.message);
    return { ...fail(errors[0] ?? "That conversation wasn't found.", errors.length ? { question: errors } : undefined), values };
  }
  let result: Awaited<ReturnType<typeof askAssistant>>;
  try {
    result = await askAssistant(user.id, parsed.data);
  } catch (error) {
    console.error("askAssistant failed", error);
    return { ...fail(askFailureMessage("provider_error")), values };
  }
  // A failed question may still have used up requests; Settings shows them.
  revalidatePath("/settings");
  if (!result.ok) return { ...fail(askFailureMessage(result.reason)), values };
  revalidatePath("/assistant");
  revalidatePath("/", "layout");
  redirect(`/assistant/${result.conversationId}#m-${result.messageId}`);
}

/** "Delete conversation" (ConfirmSubmit). Suggestions it made stay on the Suggestions page. */
export async function deleteConversationAction(formData: FormData) {
  const user = await requireUser();
  const id = ConversationIdSchema.safeParse(formText(formData, "id"));
  if (id.success) await deleteConversation(user.id, id.data);
  revalidatePath("/assistant");
  redirect("/assistant?deleted=1");
}
