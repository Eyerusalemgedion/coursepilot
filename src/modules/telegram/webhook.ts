import "server-only";
import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { telegramConfig } from "@/server/env";
import { TelegramUpdate } from "./parse";
import { handleUpdate } from "./service";

const SECRET_HEADER = "x-telegram-bot-api-secret-token";

function sameSecret(given: string | null, expected: string) {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // Constant-time compare, so the secret can't be guessed from response timing.
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Checks the request really comes from Telegram (the secret set with
 * setWebhook), handles the update, and answers with the bot's reply as a
 * Bot API method call in the response body, which Telegram then performs.
 */
export async function handleTelegramWebhook(request: Request): Promise<Response> {
  const config = telegramConfig();
  if (!config) return new Response("Not found", { status: 404 });
  if (!sameSecret(request.headers.get(SECRET_HEADER), config.webhookSecret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 200 });
  }
  const parsed = TelegramUpdate.safeParse(body);
  // Updates we don't understand are acknowledged so Telegram doesn't resend them forever.
  if (!parsed.success) return new Response(null, { status: 200 });

  try {
    const reply = await handleUpdate(parsed.data);
    if (!reply) return new Response(null, { status: 200 });
    if (reply.afterReply) after(reply.afterReply);
    return Response.json({
      method: "sendMessage",
      chat_id: reply.chatId,
      text: reply.text,
      link_preview_options: { is_disabled: true },
    });
  } catch (error) {
    // A 500 makes Telegram retry later, so a database hiccup doesn't lose the message.
    console.error("Telegram update failed", error);
    return new Response("Error", { status: 500 });
  }
}
