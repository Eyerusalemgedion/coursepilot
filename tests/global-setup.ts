import { execSync } from "node:child_process";

// Bring the test database schema up to date before any test runs.
export default function setup() {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgresql://coursepilot:coursepilot@localhost:5432/coursepilot_test";
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
