import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("a student creates a Learning Space, tracks goals, and archives it", async ({ page }) => {
  await signUp(page, "Space Tester");
  await page.goto("/learn");
  await expect(page.getByRole("heading", { level: 1, name: "Learning Spaces" })).toBeVisible();
  await expect(page.getByText("No Learning Spaces yet.")).toBeVisible();

  await page.getByRole("link", { name: "Create your first space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New Learning Space" })).toBeVisible();

  // Validation: a name is required.
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByText("Name is required.")).toBeVisible();

  await page.getByLabel("Name").fill("Web Development");
  await page.getByLabel("Description").fill("HTML, CSS and React on my own.");
  await page.getByRole("radio", { name: "Code" }).check({ force: true });
  await page.getByRole("radio", { name: "Teal" }).check({ force: true });
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Web Development" })).toBeVisible();
  await expect(page.getByText("No goals yet")).toBeVisible();

  // Goals: one dated, one undated; mark the dated one done.
  await page.getByRole("region", { name: "Add a goal" }).getByLabel("Goal", { exact: true }).fill("Build a portfolio site");
  await page.getByRole("region", { name: "Add a goal" }).getByLabel("Target date").fill(iso(new Date(Date.now() + 30 * 86_400_000)));
  await page.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByText("Goal added.")).toBeVisible();
  await page.getByRole("region", { name: "Add a goal" }).getByLabel("Goal", { exact: true }).fill("Learn CSS grid");
  await page.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByText("Learn CSS grid", { exact: true })).toBeVisible();
  await expect(page.getByText("0 of 2 goals done")).toBeVisible();

  await page.getByRole("listitem").filter({ hasText: "Build a portfolio site" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByText("1 of 2 goals done")).toBeVisible();
  await expectNoViolations(page);

  // A second space with the same name (any case) is refused.
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("web development");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByText("You already have a Learning Space with this name.").first()).toBeVisible();

  // The list and dashboard show the space with its progress.
  await page.goto("/learn");
  await expect(page.getByRole("link", { name: "Web Development" })).toBeVisible();
  await expect(page.getByText("1 of 2 goals done")).toBeVisible();
  await expectNoViolations(page);
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Web Development" })).toBeVisible();

  // Archive hides it from the main list; restore brings it back.
  await page.goto("/learn");
  await page.getByRole("link", { name: "Web Development" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("This space is archived.")).toBeVisible();
  await page.goto("/learn");
  await expect(page.getByRole("heading", { name: "Archived" })).toBeVisible();
  await expect(page.getByText("No Learning Spaces yet.")).toBeVisible();
});

test("another student's space is not found", async ({ page, browser }) => {
  await signUp(page, "Owner");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Private space");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Private space" })).toBeVisible();
  const spaceUrl = page.url();

  const other = await browser.newContext();
  const intruder = await other.newPage();
  await signUp(intruder, "Intruder");
  const response = await intruder.goto(spaceUrl);
  expect(response?.status()).toBe(404);
  expect((await intruder.goto(`${spaceUrl}/edit`))?.status()).toBe(404);
  await other.close();
});
