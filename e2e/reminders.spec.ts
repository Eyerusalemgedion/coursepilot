import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const localDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

test("a student sets reminders on a task and sees them listed", async ({ page }) => {
  await signUp(page, "Reminder Tester");
  await page.goto("/tasks");
  await page.getByLabel("What").fill("Submit visa form");
  await page.getByLabel("When").fill(`${localDay(5)}T12:00`);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("link", { name: "Edit Submit visa form" }).click();
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();

  // Relative to the due date.
  await page.getByLabel("Remind me").selectOption("1d");
  await page.getByRole("button", { name: "Set reminder" }).click();
  await expect(page.getByText("Reminder set.")).toBeVisible();

  // A chosen time in the past is refused, and the choice is kept.
  await page.getByLabel("Remind me").selectOption("custom");
  await page.getByLabel("Reminder time").fill(`${localDay(-1)}T09:00`);
  await page.getByRole("button", { name: "Set reminder" }).click();
  await expect(page.getByText("That time has already passed.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Remind me")).toHaveValue("custom");

  await page.goto("/reminders");
  await expect(page.getByText("No reminders right now.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Submit visa form" })).toBeVisible();
  await page.getByRole("button", { name: "Remove reminder: Submit visa form" }).click();
  await expect(page.getByText("No reminders set.", { exact: false })).toBeVisible();
});
