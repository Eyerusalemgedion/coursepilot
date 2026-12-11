import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// A fake Google (consent screen, token endpoint and Classroom API,
// e2e/fake-google.mjs) runs at GOOGLE_API_BASE_FOR_TESTS; playwright.config.ts
// starts it. Nothing here talks to Google itself.
const BASE = process.env.GOOGLE_API_BASE_FOR_TESTS;

// Must match the due date in e2e/fake-google.mjs: 20 days from now, 12:00 UTC.
const due = new Date(Date.now() + 20 * 86_400_000);

test("a student connects Google Classroom and finds their coursework in the inbox", async ({ page }) => {
  test.skip(!BASE, "Set GOOGLE_API_BASE_FOR_TESTS (and GOOGLE_CLIENT_ID/SECRET) to run this test against a fake Google.");
  await signUp(page, "Classroom Tester");
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Distributed Systems");
  await page.getByLabel("Course code").fill("CS401");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Distributed Systems");

  await page.goto("/settings");
  await page.getByRole("button", { name: "Connect Google Classroom" }).click();
  await expect(page.getByText("Google Classroom is connected.", { exact: false })).toBeVisible();
  await expect(page.getByText("as e2e.student@example.edu")).toBeVisible();
  // Linked automatically because the Classroom name contains CS401.
  await expect(page.getByLabel("Include CS401 Distributed Systems (A)")).toBeChecked();
  await expect(page.getByLabel("Your CoursePilot course")).toHaveValue(/.+/);

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByText("Checked 1 course. 0 new in your inbox.")).toBeVisible();

  await page.goto("/inbox");
  await expect(page.getByText("Posted in your Google Classroom course “CS401 Distributed Systems”").first()).toBeVisible();
  await page.getByRole("link", { name: /Lab report 6/ }).click();
  await expect(page.getByText("Google Classroom · CS401 Distributed Systems").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Suggested actions" }).getByLabel("Date")).toHaveValue(due.toISOString().slice(0, 10));

  await page.goto("/settings");
  await page.getByRole("button", { name: "Disconnect Google Classroom" }).click();
  await expect(page.getByRole("button", { name: "Connect Google Classroom" })).toBeVisible();
});
