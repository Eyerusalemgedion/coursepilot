import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

const fixture = (name: string) => readFileSync(path.join(__dirname, "../src/modules/files/fixtures", name));
// A 1×1 PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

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

test("a student uploads files, sees their text read without AI, and opens an image preview", async ({ page, browser }) => {
  await signUp(page, "File Uploader");
  await page.goto("/library");
  await page.getByRole("link", { name: "Upload a file" }).click();
  await expect(page.getByRole("radio", { name: "File" })).toBeChecked();
  await expectNoViolations(page);

  // Validation: a file is needed, and only the allowed types are kept.
  await page.getByRole("button", { name: "Upload to Library" }).click();
  await expect(page.getByText("Choose a file to upload.").first()).toBeVisible();
  await page.getByLabel("Choose a file").setInputFiles({ name: "drawing.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg><script>alert(1)</script></svg>") });
  await page.getByRole("button", { name: "Upload to Library" }).click();
  await expect(page.getByText(/Use a PDF, Word/).first()).toBeVisible();

  // A PDF: saved, then its text is read in the background and the page updates by itself.
  await page.getByLabel("Choose a file").setInputFiles({ name: "Lab schedule.pdf", mimeType: "application/pdf", buffer: fixture("text.pdf") });
  await page.getByRole("button", { name: "Upload to Library" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lab schedule" })).toBeVisible();
  await expect(page.getByText("Text ready")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Text from this file" }).first()).toContainText("CS401 lab schedule for 3rd year students");
  const download = page.getByRole("link", { name: "Download" });
  const res = await page.request.get((await download.getAttribute("href"))!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toMatch(/^attachment/);
  await expectNoViolations(page);
  const pdfUrl = page.url();

  // A damaged PDF: the file is kept, and Try again is offered.
  await page.goto("/library/new?type=FILE");
  await page.getByLabel("Choose a file").setInputFiles({ name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nnot really a pdf") });
  await page.getByLabel("Title").fill("Damaged handout");
  await page.getByRole("button", { name: "Upload to Library" }).click();
  await expect(page.getByText("Couldn't read the text")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Your file is saved and safe.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Couldn't read the text")).toBeVisible({ timeout: 15_000 });
  expect((await page.request.get((await page.getByRole("link", { name: "Download" }).getAttribute("href"))!)).status()).toBe(200);
  await expectNoViolations(page);

  // An image: stored and previewed, not read.
  await page.goto("/library/new?type=FILE");
  await page.getByLabel("Choose a file").setInputFiles({ name: "whiteboard.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Upload to Library" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "whiteboard" })).toBeVisible();
  await expect(page.getByText("Text not read")).toBeVisible();
  const img = page.getByRole("img", { name: "Preview of whiteboard" });
  await expect(img).toBeVisible();
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);

  // Renaming keeps the file; the type can't be changed.
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByLabel("Title").fill("Whiteboard, week 3");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Whiteboard, week 3" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Preview of Whiteboard, week 3" })).toBeVisible();

  // The Library lists files under their own filter and finds them by file name.
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "Files 3" })).toBeVisible();
  await page.getByLabel("Search your Library").fill("whiteboard.png");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: "Whiteboard, week 3" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lab schedule" })).toHaveCount(0);
  await expectNoViolations(page);

  // Another student gets nothing: not the page, not the file.
  const fileHref = await page.goto(pdfUrl).then(() => page.getByRole("link", { name: "Download" }).getAttribute("href"));
  const other = await browser.newContext();
  const intruder = await other.newPage();
  await signUp(intruder, "File Intruder");
  expect((await intruder.goto(pdfUrl))?.status()).toBe(404);
  expect((await intruder.request.get(fileHref!)).status()).toBe(404);
  await other.close();

  // Deleting the entry deletes the file.
  await page.goto(pdfUrl);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/library$/);
  expect((await page.request.get(fileHref!)).status()).toBe(404);
});
