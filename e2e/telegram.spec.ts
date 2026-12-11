import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// The bot is tested through its webhook with the fake Telegram settings from
// .env / CI. Nothing here talks to Telegram itself.
const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

test("a student links Telegram, forwards a channel post and finds it in the inbox", async ({ page, request }, info) => {
  test.skip(!SECRET, "Set TELEGRAM_WEBHOOK_SECRET (and the other TELEGRAM_* settings) to run this test.");
  const telegramUserId = 900_000_000 + Math.floor(Math.random() * 99_999_999) + info.parallelIndex;
  const from = { id: telegramUserId, is_bot: false, first_name: "E2E", username: "e2e_student" };
  let updateId = 1;
  const send = (message: Record<string, unknown>) =>
    request.post("/api/telegram/webhook", {
      headers: { "x-telegram-bot-api-secret-token": SECRET! },
      data: { update_id: updateId++, message: { message_id: updateId, date: Math.floor(Date.now() / 1000), chat: { id: telegramUserId, type: "private" }, from, ...message } },
    });

  await signUp(page, "Telegram Tester");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Connected sources" })).toBeVisible();
  await page.getByRole("button", { name: "Link Telegram" }).click();
  const command = (await page.locator("code").textContent())!;
  expect(command).toMatch(/^\/start [A-Za-z0-9_-]{22}$/);

  // The student presses Start in Telegram; Telegram calls the webhook.
  const linked = await send({ text: command });
  expect(await linked.json()).toMatchObject({ method: "sendMessage", chat_id: telegramUserId, text: expect.stringMatching(/^Linked to CoursePilot/) });
  await page.reload();
  await expect(page.getByText("Linked", { exact: true })).toBeVisible();

  // A wrong secret is refused.
  expect((await request.post("/api/telegram/webhook", { headers: { "x-telegram-bot-api-secret-token": "nope" }, data: {} })).status()).toBe(401);

  const postId = Math.floor(Math.random() * 1_000_000);
  const forwarded = await send({
    text: "Exam timetable for all students\nFinal exams start 5 January 2027.",
    forward_origin: { type: "channel", date: Math.floor(Date.now() / 1000), chat: { id: -1001234567890, type: "channel", title: "AAU Registrar", username: "aau_registrar" }, message_id: postId },
  });
  expect((await forwarded.json()).text).toMatch(/^Added to your inbox: “Exam timetable for all students”\nLooks relevant to you\./);

  await page.goto("/inbox");
  await page.getByRole("link", { name: /Exam timetable for all students/ }).click();
  await expect(page.getByText("Telegram: AAU Registrar")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open the original/ })).toHaveAttribute("href", `https://t.me/aau_registrar/${postId}`);

  // Unlink from Settings.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Unlink Telegram" }).click();
  await expect(page.getByRole("button", { name: "Link Telegram" })).toBeVisible();
  expect((await (await send({ text: "hello" })).json()).text).toMatch(/link your CoursePilot account first/);
});
