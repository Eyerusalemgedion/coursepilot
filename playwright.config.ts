import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run a production build against the database in .env.
// Set PW_CHROME_CHANNEL=chrome to use an installed Google Chrome instead of
// Playwright's bundled Chromium (npx playwright install chromium).
const PORT = 3100;
const FAKE_GOOGLE = process.env.GOOGLE_API_BASE_FOR_TESTS?.replace(/\/$/, "");
const FAKE_TELEGRAM = process.env.TELEGRAM_API_BASE_FOR_TESTS?.replace(/\/$/, "");

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    channel: process.env.PW_CHROME_CHANNEL,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHROME_CHANNEL } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: process.env.PW_CHROME_CHANNEL } },
  ],
  webServer: [
    {
      command: `npm run build && npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    // A fake Google for e2e/google-classroom.spec.ts, only when configured.
    ...(FAKE_GOOGLE
      ? [{ command: `node e2e/fake-google.mjs ${new URL(FAKE_GOOGLE).port}`, url: `${FAKE_GOOGLE}/`, reuseExistingServer: !process.env.CI }]
      : []),
    // A fake Telegram file server for e2e/telegram.spec.ts, only when configured.
    ...(FAKE_TELEGRAM
      ? [{ command: `node e2e/fake-telegram.mjs ${new URL(FAKE_TELEGRAM).port}`, url: `${FAKE_TELEGRAM}/`, reuseExistingServer: !process.env.CI }]
      : []),
  ],
});
