import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Automated WCAG checks with axe-core. These catch roughly a third of WCAG
// problems (contrast, missing labels, bad ARIA, heading/landmark issues).
// The rest needs a human: see docs/ACCESSIBILITY.md for the manual checklist.
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  // Map to a short summary so a failure message says what and where.
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of ["/", "/privacy", "/sign-in", "/sign-up", "/this-page-does-not-exist"]) {
      test(`public page ${path} has no detectable WCAG A/AA violations`, async ({ page }) => {
        await page.goto(path);
        await expectNoViolations(page);
      });
    }

    test("signed-in pages have no detectable WCAG A/AA violations", async ({ page }) => {
      // One sign-up, then ~30 pages with an axe scan each. That takes ~16s on a
      // fast machine and close to the default 30s on a 2-core CI runner, so it
      // gets the slow-test budget (3x) instead of failing on runner speed.
      test.slow();
      await page.goto("/sign-up");
      await page.getByLabel("Name").fill("A11y Tester");
      await page.getByLabel("Email").fill(`a11y-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`);
      await page.getByLabel("Password", { exact: true }).fill("correct-horse-1");
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);

      for (const path of ["/dashboard", "/settings", "/academic", "/academic/deadlines", "/academic/courses/new", "/tasks", "/tasks/calendar", "/academic/studies", "/reminders", "/inbox"]) {
        await page.goto(path);
        await expectNoViolations(page);
      }

      // Pages with real data: a course with an assignment, and the dashboard showing them.
      await page.goto("/academic/courses/new");
      await page.getByLabel("Course title").fill("Accessible Course");
      await page.getByRole("button", { name: "Add course" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Accessible Course");
      await page.getByLabel("Assignment title").fill("Essay");
      await page.getByRole("button", { name: "Add assignment" }).click();
      await expect(page.getByRole("status")).toContainText("Assignment added.");
      await page.getByLabel("Exam or quiz title").fill("Final exam");
      await page.getByLabel("Date and time").fill(`${new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)}T09:00`);
      await page.getByRole("button", { name: "Add exam or quiz" }).click();
      await expect(page.getByText("Exam or quiz added.")).toBeVisible();
      const coursePath = new URL(page.url()).pathname;
      await page.getByRole("link", { name: "Add result: Final exam" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Final exam");
      const examPath = new URL(page.url()).pathname;
      await page.goto("/tasks");
      await page.getByLabel("What").fill("Revise sorting");
      await page.getByLabel("Type").selectOption("STUDY_SESSION");
      await page.getByLabel("When").fill(`${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}T15:00`);
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(page.getByText("Added.")).toBeVisible();
      await page.getByRole("link", { name: "Edit Revise sorting" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Edit");
      const taskPath = new URL(page.url()).pathname;
      await page.goto("/academic/studies");
      await page.getByLabel("University or school name").fill("Accessible University");
      await page.getByRole("button", { name: "Add institution" }).click();
      await page.getByRole("link", { name: "Add program" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add program");
      await expectNoViolations(page);
      await page.getByLabel("Program", { exact: true }).fill("Design");
      await page.getByRole("button", { name: "Add program" }).click();
      await page.getByRole("link", { name: "Add academic year" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add academic year");
      await expectNoViolations(page);
      await page.goto("/inbox");
      await page.getByLabel("Announcement text").fill("Accessible Course midterm exam on 15 December 2030 for all students");
      await page.getByRole("button", { name: "Add to inbox" }).click();
      await page.getByRole("link", { name: "Open it" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Accessible Course midterm");
      const inboxItemPath = new URL(page.url()).pathname;
      await page.goto("/settings");
      await page.getByRole("button", { name: "Link Telegram" }).click();
      await expect(page.locator("code")).toBeVisible();
      await expectNoViolations(page);
      for (const path of ["/inbox", "/inbox?view=all", inboxItemPath, "/academic/studies", "/academic/courses/history", coursePath, `${coursePath}/edit`, examPath, "/academic", "/academic/deadlines", "/tasks", taskPath, "/tasks/calendar", "/tasks/calendar?view=week", "/dashboard"]) {
        await page.goto(path);
        await expectNoViolations(page);
      }
    });
  });
}
