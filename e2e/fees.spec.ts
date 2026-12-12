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

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
// A 1×1 PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("receipts are attached to a payment and only the owner can open them", async ({ page, browser }) => {
  await signUp(page, "Receipt Tester");
  await page.goto("/fees");
  await page.getByLabel("Name").fill("Registration");
  await page.getByLabel("Amount").fill("300");
  await page.getByLabel("Currency").fill("ETB");
  await page.getByRole("button", { name: "Add fee" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Registration");
  await page.getByLabel("Amount (ETB)").fill("300");
  await page.getByRole("button", { name: "Save to my record" }).click();
  await expect(page.getByText("Saved in your record.")).toBeVisible();

  const payment = page.getByRole("listitem").filter({ hasText: "Payment: 300.00 ETB" });
  await payment.getByText("Attach a receipt", { exact: true }).click();

  // A file that pretends to be a PNG is refused.
  await payment.getByLabel(/Receipt for payment/).setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("<svg><script>alert(1)</script></svg>") });
  await payment.getByRole("button", { name: "Add receipt" }).click();
  await expect(page.getByText("Use a PDF, PNG, JPEG or WebP file.")).toBeVisible();

  await payment.getByLabel(/Receipt for payment/).setInputFiles({ name: "bank slip.pdf", mimeType: "application/pdf", buffer: PDF });
  await payment.getByRole("button", { name: "Add receipt" }).click();
  await expect(page.getByText("Receipt added.")).toBeVisible();
  const input = page.getByLabel(/Receipt for payment/);
  if (!(await input.isVisible())) await page.getByText("Attach a receipt", { exact: true }).click();
  await page.getByLabel(/Receipt for payment/).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Add receipt" }).click();

  const receipts = page.getByRole("list", { name: /Receipts for payment/ });
  await expect(receipts.getByRole("link")).toHaveCount(2);
  await expectNoViolations(page);

  const pdfHref = (await receipts.getByRole("link", { name: /bank slip\.pdf/ }).getAttribute("href"))!;
  const res = await page.request.get(pdfHref);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toContain("attachment");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect((await res.body()).equals(PDF)).toBe(true);
  const pngHref = (await receipts.getByRole("link", { name: /photo\.png/ }).getAttribute("href"))!;
  expect((await page.request.get(pngHref)).headers()["content-type"]).toBe("image/png");

  // Another student, and someone signed out, get "not found".
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  expect((await otherPage.request.get(pdfHref)).status()).toBe(404);
  await signUp(otherPage, "Someone Else");
  expect((await otherPage.request.get(pdfHref)).status()).toBe(404);
  await other.close();

  // Removing a receipt removes the file.
  await receipts.getByRole("button", { name: "Remove receipt photo.png" }).click();
  await expect(receipts.getByRole("link")).toHaveCount(1);
  expect((await page.request.get(pngHref)).status()).toBe(404);
});
