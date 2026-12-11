import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const localDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

test("a student plans tasks, ticks one off and sees everything on the calendar", async ({ page, isMobile }) => {
  await signUp(page, "Task Tester");

  // A course with an assignment, so the calendar has academic items too.
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Operating Systems");
  await page.getByLabel("Course code").fill("CS330");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Operating Systems");
  await page.getByLabel("Assignment title").fill("Scheduler lab");
  await page.getByLabel("Due").fill(`${localDay(1)}T23:00`);
  await page.getByRole("button", { name: "Add assignment" }).click();
  await expect(page.getByText("Assignment added.")).toBeVisible();

  await page.goto("/tasks");
  await expect(page.getByText("Nothing to do.", { exact: false })).toBeVisible();

  // A study session needs a start time.
  await page.getByLabel("What").fill("Revise paging");
  await page.getByLabel("Type").selectOption("STUDY_SESSION");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Study sessions and events need a start time.")).toBeVisible();
  await expect(page.getByLabel("What")).toHaveValue("Revise paging");
  await page.getByLabel("When").fill(`${localDay(1)}T15:00`);
  await page.getByLabel("Length (minutes)").fill("90");
  await page.getByLabel("Course").selectOption({ label: "Operating Systems" });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added.")).toBeVisible();
  await expect(page.getByText("90 min", { exact: false })).toBeVisible();

  // A plain to-do, then tick it off.
  await page.getByLabel("What").fill("Buy a notebook");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Buy a notebook", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mark done: Buy a notebook" }).click();
  await expect(page.getByRole("button", { name: "Mark done: Buy a notebook" })).toHaveCount(0);
  await expect(page.getByText("Done (1)")).toBeVisible();

  // Dashboard shows the open session.
  await page.goto("/dashboard");
  await expect(page.getByText("Revise paging", { exact: true })).toBeVisible();

  // Calendar for the month of tomorrow shows both dated items.
  await page.goto(`/tasks/calendar?month=${localDay(1).slice(0, 7)}`);
  const view = isMobile ? page.getByRole("region", { name: /Agenda/ }) : page.getByRole("table");
  await expect(view.getByRole("link", { name: /Assignment: .*Scheduler lab/ })).toBeVisible();
  await expect(view.getByRole("link", { name: /Task: .*Revise paging/ })).toBeVisible();

  // Week view of tomorrow's week shows the same items.
  await page.goto(`/tasks/calendar?view=week&week=${localDay(1)}`);
  await expect(page.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(view.getByRole("link", { name: /Task: .*Revise paging/ })).toBeVisible();
  await page.getByRole("link", { name: /^Next week/ }).click();
  await expect(page).toHaveURL(/view=week&week=\d{4}-\d{2}-\d{2}/);
  await expect(view.getByRole("link", { name: /Revise paging/ })).toHaveCount(0);

  // Month navigation.
  await page.getByRole("link", { name: "Month", exact: true }).click();
  await page.getByRole("link", { name: /^Next month/ }).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
});

test("one student cannot open another student's task", async ({ browser }) => {
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signUp(ownerPage, "Owner");
  await ownerPage.goto("/tasks");
  await ownerPage.getByLabel("What").fill("Secret plan");
  await ownerPage.getByRole("button", { name: "Add", exact: true }).click();
  await ownerPage.getByRole("link", { name: "Edit Secret plan" }).click();
  await expect(ownerPage.getByRole("heading", { level: 1 })).toHaveText("Edit");
  const taskPath = new URL(ownerPage.url()).pathname;

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signUp(otherPage, "Other");
  await otherPage.goto(taskPath);
  await expect(otherPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(otherPage.getByText("Secret plan")).toHaveCount(0);
  await owner.close();
  await other.close();
});
