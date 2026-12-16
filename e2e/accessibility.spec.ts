import { expect, test } from "@playwright/test";
import { expectNoViolations } from "./helpers";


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

      for (const path of ["/dashboard", "/settings", "/academic", "/academic/deadlines", "/academic/courses/new", "/tasks", "/tasks/calendar", "/academic/studies", "/reminders", "/inbox", "/setup", "/fees", "/learn", "/learn/new", "/library", "/library/new", "/journal", "/journal/new", "/suggestions", "/assistant"]) {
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
      await page.goto("/learn/new");
      await page.getByLabel("Name").fill("Accessible Space");
      await page.getByRole("button", { name: "Create space" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Accessible Space");
      await page.getByRole("region", { name: "Add a goal" }).getByLabel("Goal", { exact: true }).fill("Read one chapter");
      await page.getByRole("button", { name: "Add goal" }).click();
      await expect(page.getByText("Goal added.")).toBeVisible();
      await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Chapter one");
      await page.getByRole("button", { name: "Add topic" }).click();
      await expect(page.getByText("Topic added.")).toBeVisible();
      await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Key terms");
      await page.getByLabel("Goes under").selectOption({ label: "Chapter one" });
      await page.getByRole("button", { name: "Add topic" }).click();
      await expect(page.getByRole("list", { name: "Subtopics of Chapter one" })).toBeVisible();
      const spacePath = new URL(page.url()).pathname;
      // An uploaded text file (its text is read) and its edit page.
      await page.goto("/library/new?type=FILE");
      await page.getByLabel("Choose a file").setInputFiles({ name: "notes.md", mimeType: "text/markdown", buffer: Buffer.from("# Chapter one\n\nKey terms and examples.") });
      await page.getByRole("button", { name: "Upload to Library" }).click();
      await expect(page.getByText("Text ready")).toBeVisible({ timeout: 15_000 });
      const filePath = new URL(page.url()).pathname;
      // A journal entry linked to the topic and the file, with a new understanding level.
      await page.goto("/journal/new");
      await page.getByLabel("Title").fill("Read chapter one");
      await page.getByRole("checkbox", { name: "Chapter one", exact: true }).check();
      await page.getByLabel("Understanding now for Chapter one").selectOption({ label: "Studying" });
      await page.getByRole("checkbox", { name: "notes", exact: true }).check();
      await page.getByLabel("What confused me").fill("Two of the key terms.");
      await page.getByRole("button", { name: "Save entry" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Read chapter one");
      const entryPath = new URL(page.url()).pathname;
      // A Markdown note written from the entry (H4).
      await page.getByRole("link", { name: "Write a note" }).click();
      const notePagePath = new URL(page.url()).pathname + new URL(page.url()).search;
      await page.getByLabel("Title").fill("Chapter one summary");
      await page.getByRole("textbox", { name: "Note" }).fill("# Key terms\n\n- **Term** and `code`\n\n> A quote\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n\n[A link](https://example.com)");
      await page.getByRole("button", { name: "Save to Library" }).click();
      await page.getByRole("link", { name: "Chapter one summary" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chapter one summary");
      const notePath = new URL(page.url()).pathname;
      await page.goto("/journal/topics");
      await page.getByRole("link", { name: "Chapter one", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chapter one");
      const topicPath = new URL(page.url()).pathname;
      for (const path of [entryPath, `${entryPath}/edit`, notePagePath, notePath, `${notePath}/edit`, "/journal", "/journal/topics", topicPath, "/journal/search", "/journal/search?q=chapter", "/journal/questions", "/journal/questions?status=resolved", `/journal/new?continue=${entryPath.split("/").pop()}`, "/journal/search?q=key&type=READ", "/journal?type=READ&from=2026-01-01", filePath, `${filePath}/edit`, "/library", "/inbox", "/inbox?view=all", "/suggestions", spacePath, `${spacePath}/edit`, "/learn", inboxItemPath, "/academic/studies", "/academic/courses/history", coursePath, `${coursePath}/edit`, examPath, "/academic", "/academic/deadlines", "/tasks", taskPath, "/tasks/calendar", "/tasks/calendar?view=week", "/dashboard"]) {
        await page.goto(path);
        await expectNoViolations(page);
      }
    });
  });
}
