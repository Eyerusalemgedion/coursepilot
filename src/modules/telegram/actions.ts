"use server";

import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/server/session";
import { telegramConfig } from "@/server/env";
import { createLinkCode, LINK_CODE_MINUTES, unlinkTelegram } from "./service";

export type LinkCodeState = ActionResult<{ link: string; command: string; botUsername: string; minutes: number }> | undefined;

export async function createLinkCodeAction(): Promise<LinkCodeState> {
  const user = await requireUser();
  const config = telegramConfig();
  if (!config) return fail("Telegram isn't set up on this CoursePilot server yet.");
  try {
    const { code } = await createLinkCode(user.id);
    return {
      ok: true,
      data: { link: `https://t.me/${config.username}?start=${code}`, command: `/start ${code}`, botUsername: config.username, minutes: LINK_CODE_MINUTES },
    };
  } catch (error) {
    console.error("createLinkCode failed", error);
    return fail("Could not create a link code. Please try again.");
  }
}

export async function unlinkTelegramAction() {
  const user = await requireUser();
  await unlinkTelegram(user.id);
  revalidatePath("/settings");
}
