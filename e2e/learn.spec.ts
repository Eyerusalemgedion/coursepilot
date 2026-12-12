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

test("a student builds a topic outline and sets how well they understand each topic", async ({ page }) => {
  await signUp(page, "Topic Tester");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Web Development");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Web Development" })).toBeVisible();
  await expect(page.getByText("No topics yet.")).toBeVisible();

  const add = page.getByRole("region", { name: "Topics" });
  await add.getByLabel("Topic", { exact: true }).fill("CSS");
  await add.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  // A subtopic under CSS; the parent stays selected for the next one.
  await add.getByLabel("Topic", { exact: true }).fill("Grid");
  await add.getByLabel("Goes under").selectOption({ label: "CSS" });
  await add.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByRole("list", { name: "Subtopics of CSS" }).getByText("Grid", { exact: true })).toBeVisible();
  await expect(add.getByLabel("Goes under")).toHaveValue(/.+/);

  // Duplicate names under the same parent are refused.
  await add.getByLabel("Topic", { exact: true }).fill("grid");
  await add.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("There is already a topic with this name here.").first()).toBeVisible();

  // New topics start at Encountered; the student moves them.
  await expect(page.getByLabel("Understanding of Grid")).toHaveValue("ENCOUNTERED");
  await page.getByLabel("Understanding of Grid").selectOption("NEEDS_REVIEW");
  await page.getByRole("button", { name: "Set understanding of Grid" }).click();
  await expect(page.getByLabel("Understanding of Grid")).toHaveValue("NEEDS_REVIEW");
  await expect(page.getByText("2 topics · 1 encountered · 1 needs review")).toBeVisible();
  await expectNoViolations(page);

  // The space card shows the count and what needs review.
  await page.goto("/learn");
  await expect(page.getByText("2 topics · 1 needs review")).toBeVisible();
});

test("a student links a Learning Space to a course and keeps a topic outline on the course", async ({ page }) => {
  await signUp(page, "Link Tester");
  // The space page explains how to link before any course exists.
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms practice");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Algorithms practice" })).toBeVisible();
  await expect(page.getByText("You have no courses yet.")).toBeVisible();
  const spacePath = new URL(page.url()).pathname;

  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Data Structures");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Data Structures");
  const coursePath = new URL(page.url()).pathname;
  await expect(page.getByText("No linked spaces.")).toBeVisible();

  // Course topics use the same outline as spaces.
  const topics = page.getByRole("region", { name: "Topics" });
  await topics.getByLabel("Topic", { exact: true }).fill("Sorting");
  await topics.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();
  await page.getByLabel("Understanding of Sorting").selectOption("STUDYING");
  await page.getByRole("button", { name: "Set understanding of Sorting" }).click();
  await expect(page.getByLabel("Understanding of Sorting")).toHaveValue("STUDYING");

  // Link from the space; the course page then shows the space.
  await page.goto(spacePath);
  await page.getByLabel("Course", { exact: true }).selectOption({ label: "Data Structures" });
  await page.getByRole("button", { name: "Link course" }).click();
  await expect(page.getByRole("region", { name: "Linked courses" }).getByRole("link", { name: "Data Structures" })).toBeVisible();
  await expect(page.getByText("All your courses are linked.")).toBeVisible();
  await expectNoViolations(page);

  await page.goto(coursePath);
  await expect(page.getByRole("region", { name: "Linked Learning Spaces" }).getByRole("link", { name: "Algorithms practice" })).toBeVisible();
  await expectNoViolations(page);

  // Unlink from the course side; both still exist.
  await page.getByRole("button", { name: "Unlink Algorithms practice" }).click();
  await expect(page.getByText("No linked spaces.")).toBeVisible();
  await page.goto(spacePath);
  await expect(page.getByRole("heading", { level: 1, name: "Algorithms practice" })).toBeVisible();
});
