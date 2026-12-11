import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("a new student sets up their studies step by step, skipping what they want", async ({ page }) => {
  await signUp(page, "Setup Tester");

  // The dashboard offers setup; nothing forces it.
  const card = page.getByRole("region", { name: "Set up your studies" });
  await expect(card).toContainText("0 of 4 done");
  await card.getByRole("link", { name: "Start setup" }).click();
  await expect(page).toHaveURL(/\/setup\?step=institution$/);
  await expect(page.getByRole("link", { name: /Institution/, exact: false }).first()).toHaveAttribute("aria-current", "step");
  await expectNoViolations(page);

  // 1. Institution
  await page.getByLabel("University or school name").fill("Addis Ababa University");
  await page.getByLabel("Short name").fill("AAU");
  await page.getByRole("button", { name: "Save and continue" }).click();

  // 2. Program
  await expect(page).toHaveURL(/step=program$/);
  await page.getByLabel("Program", { exact: true }).fill("Computer Science");
  await page.getByLabel("Current year of study").fill("3");
  await page.getByLabel("Batch or cohort").fill("Section B");
  await page.getByRole("button", { name: "Save and continue" }).click();

  // 3. Term: skipped for now.
  await expect(page).toHaveURL(/step=term$/);
  await expectNoViolations(page);
  await page.getByRole("link", { name: "Skip for now" }).click();

  // 4. Courses: two, one after the other.
  await expect(page).toHaveURL(/step=courses$/);
  for (const [code, title] of [["CS301", "Operating Systems"], ["CS305", "Databases"]]) {
    await page.getByLabel("Course title").fill(title);
    await page.getByLabel("Course code").fill(code);
    await page.getByRole("button", { name: "Add course" }).click();
    await expect(page.getByText(`${code} · ${title}`)).toBeVisible();
  }
  await expect(page.getByLabel("Course title")).toHaveValue("");
  await expectNoViolations(page);
  await page.getByRole("link", { name: "Finish" }).click();

  // Done page says what's missing; the card resumes at the skipped step.
  await expect(page.getByRole("heading", { name: "That's the end of setup" })).toBeVisible();
  await page.getByRole("link", { name: "Fill in current term" }).click();
  await expect(page).toHaveURL(/step=term$/);
  const today = new Date();
  await page.getByLabel("Term name").fill("Semester I");
  await page.getByLabel("Start date").fill(iso(new Date(today.getTime() - 30 * 86_400_000)));
  await page.getByLabel("End date").fill(iso(new Date(today.getTime() + 90 * 86_400_000)));
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Everything is done now, so the dashboard card goes away on its own.
  await expect(page).toHaveURL(/step=courses$/);
  await page.goto("/setup");
  await expect(page).toHaveURL(/step=done$/);
  await expect(page.getByRole("heading", { name: "You're set up" })).toBeVisible();
  await expectNoViolations(page);
  await page.goto("/dashboard");
  await expect(card).toHaveCount(0);

  // Everything is in the normal Academic pages.
  await page.goto("/academic/studies");
  await expect(page.getByRole("heading", { name: /Computer Science/ })).toBeVisible();
});

test("the setup card can be hidden and setup is still reachable", async ({ page }) => {
  await signUp(page, "Hide Tester");
  const card = page.getByRole("region", { name: "Set up your studies" });
  await card.getByRole("button", { name: "Hide this" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(card).toHaveCount(0);

  await page.goto("/academic/studies");
  await page.getByRole("link", { name: "Use the guided setup" }).click();
  await expect(page).toHaveURL(/\/setup\?step=institution$/);
});

test("a student finds their university in the directory, or adds one that isn't listed", async ({ page }) => {
  await signUp(page, "Directory Tester");
  await page.goto("/setup?step=institution");

  await page.getByLabel("Search for your institution").fill("AAU");
  await page.getByRole("button", { name: "Search" }).click();
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory).toContainText("Addis Ababa University");
  await expect(directory).toContainText("doesn’t mean CoursePilot works with the university");
  await expectNoViolations(page);
  await directory.getByRole("button", { name: "Add Addis Ababa University" }).click();
  await expect(page).toHaveURL(/step=program$/);

  // A university that isn't listed: the name carries over to the form.
  await page.goto("/academic/studies?q=Kotebe");
  await expect(page.getByText("No institution matches “Kotebe”")).toBeVisible();
  await expect(page.getByLabel("University or school name")).toHaveValue("Kotebe");
  await page.getByLabel("University or school name").fill("Kotebe University of Education");
  await page.getByRole("button", { name: "Add institution" }).click();

  // Each says where it came from; neither says verified.
  await expect(page.getByRole("listitem").filter({ hasText: "Addis Ababa University" }).getByText("From directory")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Kotebe University of Education" }).getByText("Added by you")).toBeVisible();
  await expect(page.getByText(/verified/i)).toHaveCount(0);

  // Searching again lists it under "Your institutions", not the directory.
  await page.getByLabel("Search for your institution").fill("addis");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("region", { name: "Your institutions" })).toContainText("Addis Ababa University");
  await expect(page.getByRole("region", { name: "Directory" })).not.toContainText("Addis Ababa University (AAU)");
});
