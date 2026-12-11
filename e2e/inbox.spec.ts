import { expect, test, type Page } from "@playwright/test";
import { signUp } from "./helpers";

async function paste(page: Page, text: string, source = "") {
  await page.getByLabel("Announcement text").fill(text);
  if (source) await page.getByLabel("Where it came from").fill(source);
  await page.getByRole("button", { name: "Add to inbox" }).click();
}

test("a 4th-year CS student pastes announcements and sees which concern them and why", async ({ page }) => {
  await signUp(page, "Inbox Tester");

  // Profile: Computer Science, year 4, taking CS401.
  await page.goto("/academic/studies");
  await page.getByLabel("University or school name").fill("Addis Ababa University");
  await page.getByRole("button", { name: "Add institution" }).click();
  await page.getByRole("link", { name: "Add program" }).click();
  await page.getByLabel("Program", { exact: true }).fill("Computer Science");
  await page.getByLabel("Current year of study").fill("4");
  await page.getByRole("button", { name: "Add program" }).click();
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Distributed Systems");
  await page.getByLabel("Course code").fill("CS401");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Distributed Systems");

  // Empty inbox: the paste form is open and the list explains itself.
  await page.goto("/inbox");
  await expect(page.getByText("Nothing here yet.", { exact: false })).toBeVisible();

  await paste(page, "CS401 assignment 2\nSubmit by 15 December 2026.", "CS Telegram channel");
  await expect(page.getByText("Added “CS401 assignment 2” to your inbox.")).toBeVisible();
  await paste(page, "Attention all 3rd year Accounting students: exam moved to Monday");
  await expect(page.getByText("Added “Attention all 3rd year", { exact: false })).toBeVisible();
  await paste(page, "The library closes early on Friday");
  await expect(page.getByText("Added “The library closes early on Friday” to your inbox.")).toBeVisible();

  // The same text again is refused, not duplicated.
  await paste(page, "the library closes early on friday");
  await expect(page.getByText("You already added this announcement", { exact: false })).toBeVisible();

  // For me: only the CS401 one, with the reason.
  await page.goto("/inbox");
  const list = page.getByRole("list").filter({ hasText: "CS401 assignment 2" });
  await expect(list.getByRole("link", { name: /CS401 assignment 2/ })).toBeVisible();
  await expect(page.getByText("Mentions CS401, your course Distributed Systems")).toBeVisible();
  await expect(page.getByRole("link", { name: /Accounting/ })).toHaveCount(0);

  // All: the Accounting one is still there, marked as not for you, with why.
  await page.getByRole("link", { name: "All", exact: true }).click();
  await expect(page.getByRole("link", { name: /Accounting students/ })).toBeVisible();
  await expect(page.getByText("Addressed to Accounting students; your program is Computer Science")).toBeVisible();

  // Needs review: the library one. The student opens it and says it's for them.
  await page.getByRole("link", { name: /Needs review/ }).click();
  await page.getByRole("link", { name: /The library closes early/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The library closes early on Friday");
  await expect(page.getByText("Kept exactly as it was received.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "This is for me" }).click();
  await expect(page.getByText("You marked this as for you.")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  await page.goto("/inbox?view=saved");
  await expect(page.getByRole("link", { name: /The library closes early/ })).toBeVisible();
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: /The library closes early/ })).toBeVisible();

  // The CS401 detail shows the stated facts with the exact words.
  await page.getByRole("link", { name: /CS401 assignment 2/ }).click();
  await expect(page.getByText("from “15 December 2026”", { exact: true })).toBeVisible();
  await expect(page.getByText("CS Telegram channel")).toBeVisible();
});

test("a suggested assignment is only added after the student checks it and fills in the missing time", async ({ page }) => {
  await signUp(page, "Suggestion Tester");
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Distributed Systems");
  await page.getByLabel("Course code").fill("CS401");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Distributed Systems");

  await page.goto("/inbox");
  await paste(page, "CS401 lab report\nSubmit by 20 June 2030.");
  await expect(page.getByText("1 suggestion")).toBeVisible();
  await page.getByRole("link", { name: "Open it" }).click();

  const card = page.getByRole("region", { name: "Suggested actions" });
  await expect(card.getByText("From “20 June 2030”.")).toBeVisible();
  await expect(card.getByText("Not stated in the announcement. Please enter it.")).toBeVisible();

  // Nothing is added until the student fills in what the announcement left out.
  await card.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card.getByText("Please enter a time.", { exact: false })).toBeVisible();
  await card.getByLabel("Time").fill("17:00");
  await card.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card.getByText("Added.")).toBeVisible();

  await card.getByRole("link", { name: "See it" }).click();
  await expect(page.getByRole("link", { name: /CS401 lab report/ }).first()).toBeVisible();
});
