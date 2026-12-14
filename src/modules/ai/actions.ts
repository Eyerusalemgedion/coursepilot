"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/session";
import { fail, type ActionResult } from "@/lib/action-result";
import { formatUsd } from "@/server/ai/pricing";
import { AI_BLOCK_MESSAGES, SetAIEnabledSchema } from "./schema";
import { runConnectionCheck, setAIEnabled } from "./service";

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
