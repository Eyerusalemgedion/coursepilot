// Production: tells Telegram to deliver messages for the bot to
// <BETTER_AUTH_URL>/api/telegram/webhook, with the secret header CoursePilot
// checks. Also sets the bot's command menu. Run once after deploying:
//
//   npm run telegram:webhook

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = (process.env.BETTER_AUTH_URL ?? "").replace(/\/$/, "");
const apiBase = process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org";
if (!token || !secret || !appUrl.startsWith("https://")) {
  console.error("Needs TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and an https:// BETTER_AUTH_URL (Telegram only calls HTTPS URLs).");
  process.exit(1);
}

async function api(method, body) {
  const res = await fetch(`${apiBase}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method} failed: ${data.description}`);
  return data.result;
}

const url = `${appUrl}/api/telegram/webhook`;
await api("setWebhook", { url, secret_token: secret, allowed_updates: ["message"] });
await api("setMyCommands", {
  commands: [
    { command: "help", description: "How to add announcements" },
    { command: "unlink", description: "Stop adding to your CoursePilot inbox" },
  ],
});
console.log(`Webhook set to ${url}`);
