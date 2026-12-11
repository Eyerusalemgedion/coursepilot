import { handleTelegramWebhook } from "@/modules/telegram/webhook";

// Telegram calls this URL with each new message sent to the bot
// (setWebhook with secret_token; see docs/TELEGRAM_SETUP.md).
export async function POST(request: Request) {
  return handleTelegramWebhook(request);
}
