import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// Light / Dark / System switching: the quick toggle, persistence across
// reloads and devices, and no flash of the wrong theme on load.

const html = (page: import("@playwright/test").Page) => page.locator("html");

test.describe("theme switching", () => {
  test.use({ colorScheme: "light" });

  test("quick toggle switches, persists and is saved to the profile", async ({ page, context }) => {
    await signUp(page, "Theme Tester");
    const group = page.getByRole("group", { name: "Theme" }).locator("visible=true");

    // Default is System: no attribute, the OS (emulated light) decides.
    await expect(html(page)).not.toHaveAttribute("data-theme");
    await expect(group.getByRole("button", { name: "Match system theme" })).toHaveAttribute("aria-pressed", "true");

    await group.getByRole("button", { name: "Dark theme" }).click();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await expect(group.getByRole("button", { name: "Dark theme" })).toHaveAttribute("aria-pressed", "true");

    // Saved on this device: the attribute is already there before any script
    // from the app runs (the inline head script sets it), so no flash.
    let atParse: string | null = null;
    page.once("domcontentloaded", async () => {
      atParse = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    });
    await page.goto("/settings");
    await expect.poll(() => atParse).toBe("dark");
    await expect(page.getByRole("combobox", { name: "Theme" })).toHaveValue("DARK");

    // Saved in the profile: a "new device" (cookie cleared) picks it up.
    await context.clearCookies({ name: "cp-theme" });
    await page.goto("/dashboard");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");

    // Back to System removes the override.
    await page.getByRole("group", { name: "Theme" }).locator("visible=true").getByRole("button", { name: "Match system theme" }).click();
    await expect(html(page)).not.toHaveAttribute("data-theme");
  });

  test("settings form changes the theme too", async ({ page }) => {
    await signUp(page, "Settings Theme");
    await page.goto("/settings");
    await page.getByRole("combobox", { name: "Theme" }).selectOption("LIGHT");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(html(page)).toHaveAttribute("data-theme", "light");
  });

  test("signed-out pages have a toggle that remembers the choice", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute("aria-pressed", "true");
  });

  test("the page-not-found page has the toggle too", async ({ page }) => {
    // Signed out, unknown pages lead to sign-in (which has a toggle), so this checks it signed in.
    await signUp(page, "Lost Student");
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });
});
