import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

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

  // A forwarded PDF is saved in CoursePilot (from the fake Telegram file server).
  if (process.env.TELEGRAM_API_BASE_FOR_TESTS) {
    const withFile = await send({
      caption: "Lab schedule",
      document: { file_id: "e2e-pdf", file_unique_id: "u1", file_name: "CS401 lab schedule.pdf", mime_type: "application/pdf", file_size: 40 },
      forward_origin: { type: "channel", date: Math.floor(Date.now() / 1000), chat: { id: -1001234567890, type: "channel", title: "AAU Registrar", username: "aau_registrar" }, message_id: postId + 1 },
    });
    expect((await withFile.json()).text).toMatch(/Saving the file in CoursePilot too/);
    // No course or audience in it, so it lands in "Needs review".
    await page.goto("/inbox?view=all");
    await page.getByRole("link", { name: /Lab schedule/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lab schedule" })).toBeVisible();
    const link = page.getByRole("link", { name: /CS401 lab schedule\.pdf/ });
    await expect(async () => {
      await page.reload();
      await expect(link).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    // Its text was read (no AI) and is shown under the file.
    await page.getByText("Text read from this file").click();
    await expect(page.getByText("CS401 lab schedule for 3rd year students")).toBeVisible();
    await expectNoViolations(page);
    const file = await page.request.get((await link.getAttribute("href"))!);
    expect(file.status()).toBe(200);
    expect((await file.body()).toString()).toContain("CS401 lab schedule");

    // Save the file to the Library (L5): its text comes along, and the Inbox then links to it.
    await page.getByRole("button", { name: "Save to Library: CS401 lab schedule.pdf" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "CS401 lab schedule" })).toBeVisible();
    await expect(page.getByText("Text ready")).toBeVisible();
    await expect(page.getByRole("region", { name: "Text from this file" }).first()).toContainText("CS401 lab schedule for 3rd year students");
    await page.goBack();
    await page.reload();
    await expect(page.getByRole("link", { name: "In your Library: CS401 lab schedule.pdf" })).toBeVisible();
  }

  // Unlink from Settings.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Unlink Telegram" }).click();
  await expect(page.getByRole("button", { name: "Link Telegram" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Link Telegram" })).toBeVisible();
  expect((await (await send({ text: "hello" })).json()).text).toMatch(/link your CoursePilot account first/);
});
