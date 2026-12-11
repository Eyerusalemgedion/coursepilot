import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// A fake Moodle serves a calendar from localhost. The app only accepts a
// localhost link when INTEGRATIONS_ALLOW_PRIVATE_URLS=true (set in CI and for
// local test runs); on a real server such links are refused.
const ALLOWED = process.env.INTEGRATIONS_ALLOW_PRIVATE_URLS === "true";

// A deadline 30 days from now (CoursePilot reads up to a year ahead).
const due = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

const calendar = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Moodle Pty Ltd//NONSGML Moodle Version 2024100700//EN",
  "BEGIN:VEVENT",
  "UID:9001@moodle.test",
  "SUMMARY:Lab report 5 is due",
  "DESCRIPTION:Upload one PDF.",
  `DTSTART:${due.replaceAll("-", "")}T120000Z`,
  "CATEGORIES:CS401",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

let server: Server;
let base = "";

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url?.startsWith("/calendar/export_execute.php")) {
      res.writeHead(200, { "content-type": "text/calendar" }).end(calendar);
    } else {
      res.writeHead(404).end("not found");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

test("a student adds their Moodle calendar and the deadline arrives in the inbox as a suggestion", async ({ page }) => {
  test.skip(!ALLOWED, "Set INTEGRATIONS_ALLOW_PRIVATE_URLS=true to run this test against a local fake Moodle.");
  await signUp(page, "Moodle Tester");
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Distributed Systems");
  await page.getByLabel("Course code").fill("CS401");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Distributed Systems");

  await page.goto("/settings");
  // A link that isn't a calendar is refused and nothing is saved.
  await page.getByLabel("Calendar link").fill(`${base}/login/index.php`);
  await page.getByRole("button", { name: "Add calendar" }).click();
  await expect(page.getByText("refused the link (404)", { exact: false })).toBeVisible();

  await page.getByLabel("Calendar link").fill(`${base}/calendar/export_execute.php?userid=1&authtoken=e2e-secret`);
  await page.getByRole("button", { name: "Add calendar" }).click();
  await expect(page.getByText("Added the calendar from 127.0.0.1. 1 upcoming event, 1 new in your inbox.")).toBeVisible();
  // The link holds a personal key, so it is never shown back.
  await expect(page.getByText("e2e-secret")).toHaveCount(0);
  await expect(page.getByText("Moodle: 127.0.0.1")).toBeVisible();

  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByText("Checked. 1 upcoming event, 0 new in your inbox.")).toBeVisible();
  // Settings with a calendar added passes the same WCAG checks as accessibility.spec.ts.
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.goto("/inbox");
  await page.getByRole("link", { name: /Lab report 5 is due/ }).click();
  await expect(page.getByText("Moodle calendar (127.0.0.1)")).toBeVisible();
  const card = page.getByRole("region", { name: "Suggested actions" });
  await expect(card.getByLabel("Date")).toHaveValue(due);
  await expect(card.getByLabel("Course")).toHaveValue(/.+/);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Remove calendar from 127.0.0.1" }).click();
  await expect(page.getByText("Moodle: 127.0.0.1")).toHaveCount(0);
});
