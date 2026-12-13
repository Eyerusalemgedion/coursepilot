import { expect, test } from "@playwright/test";

function uniqueEmail() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("sign up lands on an honest, empty dashboard; sign out and back in", async ({ page }) => {
  const email = uniqueEmail();
  const password = "correct-horse-1";

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Reem Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Reem");
  await expect(page.getByRole("heading", { name: "Academic overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal learning overview" })).toBeVisible();
  await expect(page.getByText("No active courses yet.", { exact: false })).toBeVisible();

  // Sign out (on mobile the button is inside the menu).
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);

  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("sign up shows field errors for invalid input", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Please enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Password must be at least 8 characters.")).toBeVisible();
});

test("profile changes are saved", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Profile Tester");
  await page.getByLabel("Email").fill(uniqueEmail());
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/settings");
  await page.getByLabel("Display name").fill("Pilot");
  await page.getByRole("combobox", { name: "Theme" }).selectOption("DARK");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("saved");

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pilot");
});

test("the old History address opens the Journal", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Nav Tester");
  await page.getByLabel("Email").fill(uniqueEmail());
  await page.getByLabel("Password", { exact: true }).fill("correct-horse-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/history");
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.getByRole("heading", { level: 1, name: "Journal" })).toBeVisible();
});

test("unknown pages show the custom 404", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist/at-all");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("keyboard users can skip to content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

test("visitors can learn what CoursePilot does and what it stores before signing up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What you can use" })).toBeVisible();
  // Sections are labelled from navigation.ts, so a planned one could never show as available.
  const journal = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Journal" }) });
  await expect(journal).toContainText("Available");
  const inbox = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Inbox" }) });
  await expect(inbox).toContainText("Available");
  await expect(page.getByRole("heading", { name: "How the AI works" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we collect and why" })).toBeVisible();

  await page.getByRole("link", { name: "Read the full privacy details" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();

  await page.goto("/sign-up");
  await page.getByRole("link", { name: "What we collect" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
});
