import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

test("a student saves links, a video, a book and a note, filters them, and links them to a space and a topic", async ({ page }) => {
  await signUp(page, "Library Tester");
  await page.goto("/library");
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
  await expect(page.getByText("Your Library is empty.")).toBeVisible();
  await expectNoViolations(page);

  // A space with a topic, to link to.
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Web Development");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Web Development" })).toBeVisible();
  const spacePath = new URL(page.url()).pathname;
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("CSS Grid");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  // Add from the space page: the space is pre-ticked and we come back here.
  await page.getByRole("region", { name: "Resources" }).getByRole("link", { name: "Add a resource" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add to Library" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Web Development" })).toBeChecked();
  // Validation: a link needs a web address, and only http(s).
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByText("Add the web address.")).toBeVisible();
  await page.getByLabel("Web address").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByText("Use a full web address starting with http:// or https://.")).toBeVisible();
  await page.getByLabel("Web address").fill("https://css-tricks.com/snippets/css/complete-guide-grid/");
  await page.getByLabel("Title").fill("A complete guide to CSS Grid");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page).toHaveURL(new RegExp(`${spacePath}$`));
  await expect(page.getByRole("region", { name: "Resources" }).getByRole("link", { name: "A complete guide to CSS Grid", exact: true })).toBeVisible();

  // A YouTube link typed as a plain link is recognised as a video; no title needed.
  await page.goto("/library/new");
  await page.getByLabel("Web address").fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByText("YouTube video · youtube.com")).toBeVisible();

  // A book (no web address) and a note.
  await page.goto("/library/new");
  await page.getByRole("radio", { name: "Book" }).check({ force: true });
  await page.getByLabel("Title").fill("Eloquent JavaScript");
  await page.getByLabel("Author").fill("Marijn Haverbeke");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Eloquent JavaScript" })).toBeVisible();
  await page.goto("/library/new");
  await page.getByRole("radio", { name: "Note" }).check({ force: true });
  await expect(page.getByLabel("Web address")).toHaveCount(0);
  await page.getByLabel("Title").fill("Grid vs flexbox");
  await page.getByRole("textbox", { name: "Note" }).fill("Grid for two dimensions, flexbox for one.");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByText("Grid for two dimensions, flexbox for one.")).toBeVisible();

  // Link the note to the topic from its page.
  await page.getByLabel("Link to").selectOption({ label: "CSS Grid" });
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(page.getByRole("region", { name: "Linked to" }).getByRole("link", { name: "CSS Grid" })).toBeVisible();
  await expectNoViolations(page);

  // The Library lists everything, filters by type and searches.
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "All 4" })).toBeVisible();
  await page.getByRole("link", { name: "Books 1" }).click();
  await expect(page.getByRole("link", { name: "Eloquent JavaScript", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Grid vs flexbox" })).toHaveCount(0);
  await page.goto("/library");
  await page.getByLabel("Search your Library").fill("css-tricks");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: "A complete guide to CSS Grid", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Eloquent JavaScript", exact: true })).toHaveCount(0);
  await expectNoViolations(page);

  // The space shows the note through its topic.
  await page.goto(spacePath);
  await expect(page.getByRole("region", { name: "Resources" }).getByText("via CSS Grid")).toBeVisible();
});

test("another student's Library entry is not found", async ({ page, browser }) => {
  await signUp(page, "Owner");
  await page.goto("/library/new");
  await page.getByRole("radio", { name: "Note" }).check({ force: true });
  await page.getByLabel("Title").fill("Private note");
  await page.getByRole("textbox", { name: "Note" }).fill("Only mine.");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Private note" })).toBeVisible();
  const url = page.url();

  const other = await browser.newContext();
  const intruder = await other.newPage();
  await signUp(intruder, "Intruder");
  expect((await intruder.goto(url))?.status()).toBe(404);
  expect((await intruder.goto(`${url}/edit`))?.status()).toBe(404);
  await intruder.goto("/library");
  await expect(intruder.getByText("Your Library is empty.")).toBeVisible();
  await other.close();
});
