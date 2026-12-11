import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("a student records a fee and payments, and sees what is left", async ({ page }) => {
  await signUp(page, "Fee Tester");
  await page.goto("/fees");
  await expect(page.getByRole("heading", { level: 1, name: "Fees" })).toBeVisible();
  await expect(page.getByText("doesn’t check payments with your university", { exact: false })).toBeVisible();

  // Validation: currency must be a code.
  await page.getByLabel("Name").fill("Tuition, Semester I");
  await page.getByLabel("Amount").fill("12,000");
  await page.getByLabel("Currency").fill("E1");
  await page.getByRole("button", { name: "Add fee" }).click();
  await expect(page.getByText("Use the 3-letter currency code", { exact: false })).toBeVisible();

  const due = iso(new Date(Date.now() + 10 * 86_400_000));
  await page.getByLabel("Currency").fill("ETB");
  await page.getByLabel("Due date").fill(due);
  await page.getByRole("button", { name: "Add fee" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tuition, Semester I");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Not paid");

  // A payment and a scholarship.
  await page.getByLabel("Amount (ETB)").fill("5000");
  await page.getByLabel("Paid by").fill("Telebirr");
  await page.getByLabel("Reference").fill("TX123");
  await page.getByRole("button", { name: "Save to my record" }).click();
  await expect(page.getByText("Saved in your record.")).toBeVisible();
  await page.getByLabel("What is it?").selectOption("DISCOUNT");
  await page.getByLabel("Amount (ETB)").fill("2000");
  await page.getByRole("button", { name: "Save to my record" }).click();

  const balance = page.getByRole("region", { name: "By your records" });
  await expect(balance).toContainText("Still to pay");
  await expect(balance).toContainText("5,000.00 ETB");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Partly paid");
  await expect(page.getByText("Telebirr · Ref. TX123", { exact: false })).toBeVisible();
  await expect(page.getByText(/verified|confirmed|cleared/i)).toHaveCount(0);

  // A reminder before the due date.
  await page.getByLabel("Remind me").selectOption("1d");
  await page.getByRole("button", { name: "Set reminder" }).click();
  await expect(page.getByText("Reminder set.")).toBeVisible();
  await expectNoViolations(page);

  // Totals on the Fees page, and the fee on the deadlines page.
  await page.goto("/fees");
  await expect(page.getByText("5,000.00 ETB").first()).toBeVisible();
  await expectNoViolations(page);
  await page.goto("/academic/deadlines");
  await expect(page.getByRole("region", { name: "Fees still to pay" })).toContainText("Tuition, Semester I");

  // Remove the discount: the balance goes back up.
  await page.goto("/fees");
  await page.getByRole("link", { name: "Tuition, Semester I" }).click();
  await page.getByRole("button", { name: /Remove discount or scholarship of 2,000.00 ETB/ }).click();
  await expect(page.getByRole("region", { name: "By your records" })).toContainText("7,000.00 ETB");
});
