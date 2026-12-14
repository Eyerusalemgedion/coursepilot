import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

// A2: "Summarize with AI" on a Library note. The server runs with
// AI_PROVIDER=scripted: the reply is canned, but it goes through the real
// path (limits, usage log, JSON check, quote check, saving).

const NOTE = [
  "Grid is a two-dimensional layout system for rows and columns at the same time.",
  "Flexbox lays out items along a single axis, either a row or a column.",
  "Use grid for the overall page layout and flexbox for components inside it.",
  "Both are supported in every current browser without prefixes.",
].join("\n");

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("summarize a note, with quotes, then regenerate and delete", async ({ page }) => {
      await signUp(page, "Summary Tester");

      // A link can't be summarized: CoursePilot doesn't open web pages.
      await page.goto("/library/new");
      await page.getByLabel("Web address").fill("https://example.com/grid");
      await page.getByRole("button", { name: "Save to Library" }).click();
      const summary = page.getByRole("region", { name: "AI summary", exact: true });
      await expect(summary.getByText(/doesn.t open web pages/)).toBeVisible();

      await page.goto("/library/new");
      await page.getByRole("radio", { name: "Note" }).check({ force: true });
      await page.getByLabel("Title").fill("Grid vs flexbox");
      await page.getByRole("textbox", { name: "Note" }).fill(NOTE);
      await page.getByRole("button", { name: "Save to Library" }).click();

      // AI is off by default: the card says so and links to Settings.
      await expect(summary.getByText("AI is off for your account.")).toBeVisible();
      await expect(summary.getByRole("button", { name: "Summarize with AI" })).toHaveCount(0);
      const notePath = new URL(page.url()).pathname;

      await page.goto("/settings");
      await page.getByRole("region", { name: "AI", exact: true }).getByRole("button", { name: "Turn AI on" }).click();
      await expect(page.getByRole("button", { name: "Turn AI off" })).toBeVisible();

      await page.goto(notePath);
      await summary.getByRole("button", { name: "Summarize with AI" }).click();
      await expect(summary.getByRole("status")).toHaveText(/Summary saved\./);
      await expect(summary.getByText("Written by AI")).toBeAttached();
      await expect(summary.getByText(/Scripted test reply/)).toBeVisible();
      // Each point shows the words from the note it is based on.
      await expect(summary.locator("blockquote").first()).toContainText("Grid is a two-dimensional layout system");
      await expectNoViolations(page);

      // The message reads the same after regenerating, so wait for the action's response.
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(notePath)),
        summary.getByRole("button", { name: "Regenerate" }).click(),
      ]);
      await expect(summary.getByRole("button", { name: "Regenerate" })).toBeEnabled();

      // The usage log in Settings shows both requests.
      await page.goto("/settings");
      await expect(page.getByRole("table").getByRole("cell", { name: "Library summary" })).toHaveCount(2);

      await page.goto(notePath);
      await summary.getByRole("button", { name: "Delete summary" }).click();
      await expect(summary.getByRole("status")).toHaveText("Summary deleted.");
      await expect(summary.locator("blockquote")).toHaveCount(0);
      // The note itself is untouched.
      await expect(page.getByText("Flexbox lays out items along a single axis")).toBeVisible();
    });
  });
}
