// Local development without a public URL: asks Telegram for new messages
// (getUpdates long polling) and passes each one to your local CoursePilot's
// webhook route, exactly as Telegram would in production. Replies the route
// returns are sent back through the Bot API.
//
//   npm run dev                (in one terminal)
//   npm run telegram:poll      (in another)
//
// Note: Telegram allows either a webhook or polling, not both, so this
// removes any webhook set on the bot. Run `npm run telegram:webhook` again
// on your deployed server afterwards.

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const apiBase = process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org";
if (!token || !secret) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in .env first (see docs/TELEGRAM_SETUP.md).");
  process.exit(1);
}

async function api(method, body) {
  const res = await fetch(`${apiBase}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method} failed: ${data.description}`);
  return data.result;
}

await api("deleteWebhook", { drop_pending_updates: false });
const me = await api("getMe");
console.log(`Polling for @${me.username}. Forward a message to the bot; Ctrl+C to stop.`);

let offset = 0;
let stopped = false;
process.on("SIGINT", () => {
  stopped = true;
  console.log("\nStopping after the current request…");
});

while (!stopped) {
  let updates = [];
  try {
    updates = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message"] });
  } catch (error) {
    console.error(String(error));
    await new Promise((r) => setTimeout(r, 3000));
    continue;
  }
  for (const update of updates) {
    offset = update.update_id + 1;
    const res = await fetch(`${appUrl}/api/telegram/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
      body: JSON.stringify(update),
    });
    console.log(`update ${update.update_id} -> ${res.status}`);
    const text = await res.text();
    if (res.ok && text) {
      const { method, ...params } = JSON.parse(text);
      if (method) await api(method, params);
    }
  }
}
