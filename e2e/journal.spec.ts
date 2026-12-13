import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

test("a student records learning, links topics and evidence, and sees their understanding change", async ({ page }) => {
  await signUp(page, "Journal Tester");

  await page.goto("/journal");
  await expect(page.getByRole("heading", { level: 1, name: "Journal" })).toBeVisible();
  await expect(page.getByText("Nothing recorded yet.")).toBeVisible();

  // A space with a topic to write about.
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Algorithms" })).toBeVisible();
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Recursion");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  // "Record learning" on the space fills in the space.
  await page.getByRole("link", { name: "Record learning", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Record learning" })).toBeVisible();
  await expect(page.getByLabel("Learning Space")).toHaveValue(/.+/);

  // Validation: a title is required and the date can't be in the future.
  await page.getByLabel("Date").fill("2099-01-01");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("Title is required.")).toBeVisible();
  await expect(page.getByText("The date can't be in the future.")).toBeVisible();

  await page.getByLabel("Date").fill(new Date().toISOString().slice(0, 10));
  await page.getByRole("radio", { name: /Practiced/ }).check({ force: true });
  await page.getByLabel("Title").fill("Recursion exercises");
  await page.getByLabel("Duration (minutes)").fill("45");
  await page.getByLabel("What I learned").fill("Write the base case first.");
  await page.getByLabel("What confused me").fill("Why the call stack overflows.");
  await page.getByRole("checkbox", { name: "Recursion" }).check();
  await page.getByLabel("Understanding now for Recursion").selectOption({ label: "Practiced" });
  await page.getByLabel("Upload a file").setInputFiles({ name: "solutions.md", mimeType: "text/markdown", buffer: Buffer.from("# Solutions\n\nfactorial, fibonacci") });
  await page.getByRole("button", { name: "Save entry" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Recursion exercises" })).toBeVisible();
  await expect(page.getByText("Practiced ·")).toBeVisible();
  await expect(page.getByText("45 min")).toBeVisible();
  await expect(page.getByText("Write the base case first.")).toBeVisible();
  await expect(page.getByText("Understanding changed with this entry")).toBeVisible();
  // The file went to the Library first and is linked here.
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();
  await expectNoViolations(page);
  const entryUrl = page.url();

  // The topic shows its new level on the space page.
  await page.getByRole("link", { name: "Algorithms" }).click();
  await expect(page.getByRole("region", { name: "Topics" }).getByText("Practiced").first()).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();

  // Listed in the Journal; edit it.
  await page.goto("/journal");
  await expect(page.getByRole("link", { name: "Recursion exercises" })).toBeVisible();
  await page.goto(entryUrl);
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Recursion exercises");
  await expect(page.getByRole("checkbox", { name: "Recursion" })).toBeChecked();
  await page.getByLabel("Title").fill("Recursion practice");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recursion practice" })).toBeVisible();

  // Delete: the entry goes, the topic and the file stay.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.getByText("Nothing recorded yet.")).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();
});
