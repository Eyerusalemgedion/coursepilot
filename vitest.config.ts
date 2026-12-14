import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

// Tests run in Node against a separate test database (never the dev or prod one).
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://coursepilot:coursepilot@localhost:5432/coursepilot_test";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // `server-only` throws outside a React Server environment; tests run on the server anyway.
      "server-only": path.resolve(__dirname, "tests/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // Database tests share one database, so run test files one at a time.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DATABASE_URL,
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
      BETTER_AUTH_URL: "http://localhost:3000",
      FILE_STORAGE_DIR: path.join(os.tmpdir(), "coursepilot-test-files"),
    },
  },
});
