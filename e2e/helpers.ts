import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function signUp(page: Page, name = "Test Student") {
  const email = uniqueEmail();
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

// Automated WCAG checks with axe-core. These catch roughly a third of WCAG
// problems (contrast, missing labels, bad ARIA, heading/landmark issues).
// The rest needs a human: see docs/ACCESSIBILITY.md for the manual checklist.
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function expectNoViolations(page: Page) {
  // Next.js streams page metadata: for browsers the <title> can arrive after
  // the load event. Wait for it so axe doesn't report "document-title" on a
  // page that is still streaming (this caused intermittent CI failures).
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  // Map to a short summary so a failure message says what and where.
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}
