import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

// A4: "Suggest topics" on a Learning Space and "Find matching topics" on a
// Library entry. The server runs with AI_PROVIDER=scripted: replies are canned
// but go through the real path (limits, JSON check, quote check, suggestions).

const NOTE = [
  "Merge sort splits a list in half, sorts each half and merges them back together.",
  "Quicksort picks a pivot and partitions the list around it.",
].join("\n");

async function turnAIOn(page: Page) {
  await page.goto("/settings");
  await page.getByRole("region", { name: "AI", exact: true }).getByRole("button", { name: "Turn AI on" }).click();
  await expect(page.getByRole("button", { name: "Turn AI off" })).toBeVisible();
}

test("AI suggests a topic from a linked note; the student renames and adds it, and it shows as AI until renamed", async ({ page }) => {
  await signUp(page, "Topic Suggester");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Algorithms");
  const spacePath = new URL(page.url()).pathname;
  const card = page.getByRole("region", { name: "Topic suggestions" });

  // AI is off by default: the card says so and sends nothing.
  await expect(card.getByText("AI is off.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Suggest topics with AI" })).toHaveCount(0);

  await turnAIOn(page);
  await page.goto(spacePath);
  // Nothing to read yet: it says why instead of asking the AI.
  await card.getByRole("button", { name: "Suggest topics with AI" }).click();
  await expect(card.getByText("None of this space's Library entries has text CoursePilot can read yet.", { exact: false })).toBeVisible();

  await page.goto(`/library/new?space=${spacePath.split("/").pop()}`);
  await page.getByRole("radio", { name: "Note" }).check({ force: true });
  await page.getByLabel("Title").fill("Sorting notes");
  await page.getByRole("textbox", { name: "Note" }).fill(NOTE);
  await page.getByRole("button", { name: "Save to Library" }).click();
  // Saved from the space, so it goes back there.
  await expect(page).toHaveURL(new RegExp(`${spacePath}$`));
  await card.getByRole("button", { name: "Suggest topics with AI" }).click();
  await expect(card.getByText("1 suggestion is waiting for you below.")).toBeVisible();
  await page.reload();
  await expect(card.getByText("Add the topic Scripted: Merge sort splits a to Algorithms")).toBeVisible();
  await expect(card.getByText("“Merge sort splits a list in half", { exact: false })).toBeVisible();
  // Nothing was added yet; it also waits on the Suggestions page.
  await expect(page.getByRole("region", { name: "Topics", exact: true }).getByText("No topics yet.")).toBeVisible();
  await expectNoViolations(page);

  await card.getByLabel("Topic name").fill("Merge sort");
  await card.getByRole("button", { name: "Add topic" }).click();
  const outline = page.getByRole("region", { name: "Topics", exact: true });
  await expect(outline.getByText("Merge sort", { exact: true }).first()).toBeVisible();
  await expect(outline.getByText("Suggested by AI")).toBeAttached();
  await expect(card.getByText("Add the topic")).toHaveCount(0);

  // Renaming makes it the student's own: the AI label goes.
  await outline.locator("summary", { hasText: "Rename" }).first().click();
  await outline.getByLabel("Topic name").fill("Merge sort (divide and conquer)");
  await outline.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(outline.getByText("Renamed.")).toBeVisible();
  await page.reload();
  await expect(outline.getByText("Merge sort (divide and conquer)", { exact: true }).first()).toBeVisible();
  await expect(outline.getByText("Suggested by AI")).toHaveCount(0);
});

test("AI finds which topic a Library entry is about, and the link is added on Accept", async ({ page }) => {
  await signUp(page, "Topic Matcher");
  await turnAIOn(page);
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms");
  await page.getByRole("button", { name: "Create space" }).click();
  const topics = page.getByRole("region", { name: "Topics", exact: true });
  await topics.getByLabel("Topic", { exact: true }).fill("Sorting");
  await topics.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  await page.goto("/library/new");
  await page.getByRole("radio", { name: "Note" }).check({ force: true });
  await page.getByLabel("Title").fill("Sorting notes");
  await page.getByRole("textbox", { name: "Note" }).fill(NOTE);
  await page.getByRole("button", { name: "Save to Library" }).click();

  const card = page.getByRole("region", { name: "Matching topics" });
  await card.getByRole("button", { name: "Find matching topics with AI" }).click();
  await expect(card.getByText("1 suggestion is waiting for you below.")).toBeVisible();
  await page.reload();
  await expect(card.getByText("Link the Library item Sorting notes to the topic Sorting")).toBeVisible();
  await expectNoViolations(page);
  await card.getByRole("button", { name: "Add link" }).click();
  await expect(card.getByText("Link the Library item")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Linked to" }).getByText("Sorting", { exact: false }).first()).toBeVisible();
});
