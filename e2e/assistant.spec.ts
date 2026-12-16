import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

// A5 "Ask my history". The server runs with AI_PROVIDER=scripted: the model's
// turns are canned (search for the question's longest word, then cite the
// first record found), but tools, citation checks, limits and saving are real.

async function turnAIOn(page: Page) {
  await page.goto("/settings");
  await page.getByRole("region", { name: "AI", exact: true }).getByRole("button", { name: "Turn AI on" }).click();
  await expect(page.getByRole("button", { name: "Turn AI off" })).toBeVisible();
}

test("asks about a journal entry, gets an answer with a source link, says when it can't find something, and deletes the conversation", async ({ page }) => {
  await signUp(page, "History Asker");

  // AI is off by default: no question box, a pointer to Settings.
  await page.goto("/assistant");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Assistant");
  await expect(page.getByText("AI is off.")).toBeVisible();
  await expect(page.getByLabel("Your question")).toHaveCount(0);

  await page.goto("/journal/new");
  await page.getByLabel("Title").fill("Graph traversal");
  await page.getByLabel("What I learned").fill("Breadth-first search visits neighbours first, using a queue.");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Graph traversal");
  const entryPath = new URL(page.url()).pathname;

  await turnAIOn(page);
  await page.goto("/assistant");
  await page.getByLabel("Your question").fill("How does breadth-first search work?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page).toHaveURL(/\/assistant\/[a-z0-9]+#m-/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How does breadth-first search work?");
  const conversation = page.getByRole("list", { name: "Conversation" });
  await expect(conversation.getByText("Answer written by AI")).toBeAttached();
  await expect(conversation.getByRole("link", { name: "Source 1: Graph traversal" })).toHaveAttribute("href", entryPath);
  await expect(conversation.getByRole("link", { name: "Graph traversal", exact: true })).toHaveAttribute("href", entryPath);
  await expectNoViolations(page);

  // A follow-up the records can't answer: it says so instead of guessing.
  await page.getByLabel("Your follow-up question").fill("What is photosynthesis?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(conversation.getByText("I couldn't find this in your records.")).toBeVisible();
  await expect(conversation.getByText("You asked")).toHaveCount(2);

  await page.goto("/assistant");
  await expect(page.getByRole("link", { name: "How does breadth-first search work?" })).toBeVisible();
  await expect(page.getByText("2 questions", { exact: false })).toBeVisible();
  await expectNoViolations(page);

  await page.getByRole("link", { name: "How does breadth-first search work?" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page.getByText("Conversation deleted.")).toBeVisible();
  await expect(page.getByText("No conversations yet.", { exact: false })).toBeVisible();
});

test("another student's conversation is not found", async ({ page, browser }) => {
  await signUp(page, "Owner Student");
  await turnAIOn(page);
  await page.goto("/assistant");
  await page.getByLabel("Your question").fill("anything at all?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page).toHaveURL(/\/assistant\/[a-z0-9]+#m-/);
  const path = new URL(page.url()).pathname;

  const other = await browser.newPage();
  await signUp(other, "Other Student");
  const res = await other.goto(path);
  expect(res?.status()).toBe(404);
  await other.close();
});

test.describe("dark theme", () => {
  test.use({ colorScheme: "dark" });
  test("the conversation page passes axe in dark theme", async ({ page }) => {
    await signUp(page, "Dark Asker");
    await page.goto("/journal/new");
    await page.getByLabel("Title").fill("Hash tables");
    await page.getByLabel("What I learned").fill("Hashing maps keys to buckets.");
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hash tables");
    await turnAIOn(page);
    await page.goto("/assistant");
    await expectNoViolations(page);
    await page.getByLabel("Your question").fill("What is hashing?");
    await page.getByRole("button", { name: "Ask" }).click();
    await expect(page.getByRole("link", { name: "Source 1: Hash tables" })).toBeVisible();
    await expectNoViolations(page);
  });
});
