import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

// A6: the dashboard's "Next steps", picked by fixed rules from the student's
// own records (no AI, nothing shown without a record behind it).

test("Next steps start empty, then show an open question and a next step from the journal, each with its reason", async ({ page }) => {
  await signUp(page, "Next Stepper");
  const card = page.getByRole("region", { name: "Next steps" });
  await expect(card.getByText("Nothing needs you right now.", { exact: false })).toBeVisible();

  await page.goto("/journal/new");
  await page.getByLabel("Title").fill("Graph traversal");
  await page.getByLabel("What confused me").fill("Why breadth-first search needs a queue");
  await page.getByLabel(/What's next/).fill("Try depth-first search on the same graph");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Graph traversal");
  const entryPath = new URL(page.url()).pathname;

  await page.goto("/dashboard");
  await expect(card.getByText("Clear up: Why breadth-first search needs a queue", { exact: true })).toBeVisible();
  await expect(card.getByText("You wrote this confused you in “Graph traversal”", { exact: false })).toBeVisible();
  await expect(card.getByRole("link", { name: "Open the entry: Clear up: Why breadth-first search needs a queue" })).toHaveAttribute("href", entryPath);
  await expect(card.getByText("Try depth-first search on the same graph", { exact: true })).toBeVisible();
  await expect(card.getByRole("link", { name: /^Continue: / })).toHaveAttribute("href", `/journal/new?continue=${entryPath.split("/").pop()}`);
  await expectNoViolations(page);
});
