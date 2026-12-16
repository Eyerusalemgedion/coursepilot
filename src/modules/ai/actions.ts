"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { formatUsd } from "@/server/ai/pricing";
import { AI_BLOCK_MESSAGES, AI_PROVIDER_LABELS, SetAIEnabledSchema, SetAIProviderSchema } from "./schema";
import { runConnectionCheck, setAIEnabled, setAIProvider } from "./service";

export async function setAIEnabledAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = SetAIEnabledSchema.safeParse(formData.get("ai"));
  if (!parsed.success) return fail("Please choose on or off.");
  try {
    await setAIEnabled(user.id, parsed.data);
  } catch (error) {
    console.error("setAIEnabled failed", error);
    return fail("Could not save your AI setting. Please try again.");
  }
  revalidatePath("/settings");
  return { ok: true, data: undefined };
}

export type CheckAIState = ActionResult<string> | undefined;

export async function checkAIAction(): Promise<ActionResult<string>> {
  const user = await requireUser();
  try {
    const result = await runConnectionCheck(user.id);
    revalidatePath("/settings");
    if (!result.ok) return fail(AI_BLOCK_MESSAGES[result.reason]);
    return { ok: true, data: `AI works. ${result.model} answered using ${result.tokens} tokens (about ${formatUsd(result.costMicros)}).` };
  } catch (error) {
    console.error("checkAI failed", error);
    return fail(AI_BLOCK_MESSAGES.provider_error);
  }
}

/** Settings > AI provider (ADR-048). A change turns AI off until the student turns it on for the new provider. */
export async function setAIProviderAction(_prev: ActionResult<string> | undefined, formData: FormData): Promise<ActionResult<string>> {
  const user = await requireUser();
  const parsed = SetAIProviderSchema.safeParse(formData.get("provider"));
  if (!parsed.success) return fail("Please choose a provider.");
  try {
    const r = await setAIProvider(user.id, parsed.data);
    if (!r.ok) return fail("That provider isn't set up on this server.");
    revalidatePath("/settings");
    const name = AI_PROVIDER_LABELS[parsed.data];
    return { ok: true, data: r.changed ? `Switched to ${name}. AI is off until you read what that means below and turn it on again.` : `${name} was already your provider.` };
  } catch (error) {
    console.error("setAIProvider failed", error);
    return fail("Could not save your AI provider. Please try again.");
  }
}
