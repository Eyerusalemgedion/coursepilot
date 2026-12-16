import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

// Settings > AI (A1, ADR-042). The server runs with AI_PROVIDER=scripted, so
// nothing leaves the machine: replies are canned and the page says so.

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
  test.use({ colorScheme });
  test("AI is off by default, can be turned on, checked and turned off", async ({ page }) => {
    await signUp(page, "AI Tester");
    await page.goto("/settings");
    const ai = page.getByRole("region", { name: "AI", exact: true });

    // Off by default, with what turning it on means before the button.
    await expect(ai.getByText("Nothing of yours is sent to an AI service.")).toBeVisible();
    await expect(ai.getByText("Test mode: replies are scripted")).toBeVisible();
    // Test mode names no real provider, so it shows no provider's data promises (ADR-048).
    await expect(ai.getByText(/Provider: Scripted test replies/)).toBeVisible();
    await expect(ai.getByText(/requests go to no provider \(test mode\)/)).toBeVisible();
    await expect(ai.getByRole("group", { name: "AI provider" })).toHaveCount(0);
    await expect(ai.getByText("No AI requests yet.")).toBeVisible();
    await expect(ai.getByRole("button", { name: "Check AI" })).toHaveCount(0);
    await expectNoViolations(page);

    await ai.getByRole("button", { name: "Turn AI on" }).click();
    await expect(ai.getByText(/^On$/)).toBeVisible();
    await ai.getByRole("button", { name: "Check AI" }).click();
    await expect(ai.getByRole("status")).toContainText("AI works. claude-sonnet-5-5 answered");
    await page.reload();
    const table = ai.getByRole("table", { name: /Your last 1 AI requests/ });
    await expect(table.getByRole("cell", { name: "Check AI" })).toBeVisible();
    await expect(table.getByRole("cell", { name: "Answered" })).toBeVisible();
    await expect(ai.getByText(/1 of \d+ requests/)).toBeVisible();
    await expectNoViolations(page);

    await ai.getByRole("button", { name: "Turn AI off" }).click();
    await expect(ai.getByText("Nothing of yours is sent to an AI service.")).toBeVisible();
    // The log stays, so the student can still see what was used.
    await expect(table.getByRole("cell", { name: "Check AI" })).toBeVisible();
  });
  });
}

test("the privacy page explains what AI sends and to whom", async ({ page }) => {
  await page.goto("/privacy#ai");
  await expect(page.getByRole("heading", { name: "AI", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Anthropic (Claude)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Google (Gemini)" })).toBeVisible();
  // The free-tier caveat is stated, not hidden (ADR-048).
  await expect(page.getByText(/On Google's free tier, Google may use what CoursePilot sends/)).toBeVisible();
  await expect(page.getByText(/Off by default/)).toBeVisible();
});
