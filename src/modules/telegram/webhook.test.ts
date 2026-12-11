import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { resetDatabase } from "../../../tests/db-helpers";
import { update } from "./fixtures/updates";

// env() is read once and cached, so the Telegram settings are set before any import runs.
const SECRET = vi.hoisted(() => {
  const secret = "test-webhook-secret-test-webhook-secret";
  process.env.TELEGRAM_BOT_TOKEN = "123456789:AAH-abcdefghijklmnopqrstuvwxyz0123";
  process.env.TELEGRAM_BOT_USERNAME = "CoursePilotTestBot";
  process.env.TELEGRAM_WEBHOOK_SECRET = secret;
  return secret;
});

let handleTelegramWebhook: (r: Request) => Promise<Response>;
beforeAll(async () => {
  ({ handleTelegramWebhook } = await import("./webhook"));
});
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const post = (body: unknown, secret: string | null = SECRET) =>
  handleTelegramWebhook(
    new Request("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("Telegram webhook", () => {
  it("rejects requests without the right secret", async () => {
    expect((await post(update({ text: "hi" }), null)).status).toBe(401);
    expect((await post(update({ text: "hi" }), `${SECRET}x`)).status).toBe(401);
    expect((await post(update({ text: "hi" }), "s".repeat(SECRET.length))).status).toBe(401);
  });

  it("answers with the bot's reply as a sendMessage call", async () => {
    const res = await post(update({ text: "hello" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ method: "sendMessage", chat_id: 777000111, text: expect.stringMatching(/link your CoursePilot account first/) });
  });

  it("acknowledges updates it doesn't understand so Telegram doesn't resend them", async () => {
    expect((await post("not json")).status).toBe(200);
    expect((await post({ update_id: 1, edited_message: {} })).status).toBe(200);
  });
});
