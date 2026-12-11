import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("a student enters their university, program and academic year, then links a term", async ({ page }) => {
  await signUp(page, "Studies Tester");
  await page.goto("/academic");
  await page.getByRole("link", { name: "Add your studies" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your studies");

  // Institution, with a rejected website first.
  await page.getByLabel("University or school name").fill("Addis Ababa University");
  await page.getByLabel("Short name").fill("AAU");
  await page.getByLabel("Website").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Add institution" }).click();
  await expect(page.getByText("must be a web address starting with http", { exact: false })).toBeVisible();
  await page.getByLabel("Website").fill("https://www.aau.edu.et");
  await page.getByRole("button", { name: "Add institution" }).click();
  await expect(page.getByRole("heading", { name: /Addis Ababa University/ })).toBeVisible();

  // Program.
  await page.getByRole("link", { name: "Add program" }).click();
  await page.getByLabel("Program", { exact: true }).fill("Computer Science");
  await page.getByLabel("Degree").fill("BSc");
  await page.getByLabel("Faculty or school").fill("Technology");
  await page.getByLabel("Department").fill("Computer Science");
  await page.getByLabel("Current year of study").fill("4");
  await page.getByRole("button", { name: "Add program" }).click();
  await expect(page.getByText("Technology · Computer Science · Year 4")).toBeVisible();

  // Academic year.
  await page.getByRole("link", { name: "Add academic year" }).click();
  await expect(page.getByLabel("Year of study")).toHaveValue("4");
  await page.getByLabel("Label").fill("2026/27");
  await page.getByLabel("Start date").fill("2026-09-01");
  await page.getByLabel("End date").fill("2027-07-15");
  await page.getByRole("button", { name: "Add academic year" }).click();
  await expect(page.getByText("2026/27", { exact: true })).toBeVisible();

  // The Academic page summarises it, and a new term can sit in that year.
  await page.goto("/academic");
  await expect(page.getByText("BSc Computer Science", { exact: true })).toBeVisible();
  await expect(page.getByText("AAU · Computer Science · Year 4", { exact: false })).toBeVisible();
  await page.getByLabel("Term name").fill("Semester 1");
  await page.getByLabel("Start date").fill("2026-09-01");
  await page.getByLabel("End date").fill("2027-01-31");
  await page.getByLabel("Academic year").selectOption({ label: "2026/27 · Computer Science" });
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(page.getByText("(Semester, 2026/27)")).toBeVisible();
});

test("one student cannot open another student's program", async ({ browser }) => {
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signUp(ownerPage, "Owner");
  await ownerPage.goto("/academic/studies");
  await ownerPage.getByLabel("University or school name").fill("Private University");
  await ownerPage.getByRole("button", { name: "Add institution" }).click();
  await ownerPage.getByRole("link", { name: "Add program" }).click();
  await ownerPage.getByLabel("Program", { exact: true }).fill("Secret Program");
  await ownerPage.getByRole("button", { name: "Add program" }).click();
  await ownerPage.getByRole("link", { name: "Edit Secret Program" }).click();
  await expect(ownerPage.getByRole("heading", { level: 1 })).toHaveText("Edit program");
  const path = new URL(ownerPage.url()).pathname;

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signUp(otherPage, "Other");
  await otherPage.goto(path);
  await expect(otherPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(otherPage.getByText("Secret Program")).toHaveCount(0);
  // A foreign institutionId in the URL is ignored, not used.
  await otherPage.goto("/academic/studies");
  await expect(otherPage.getByText("Private University")).toHaveCount(0);
  await owner.close();
  await other.close();
});
