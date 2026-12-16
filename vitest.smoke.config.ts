import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "vitest/config";

// `npm run ai:smoke`: a LIVE check against a real AI provider, run by hand on
// your own machine (ADR-048). Separate from `npm test`, which never sends
// anything. Reads keys from .env; never prints them. Costs a few cents at most.
loadEnv({ path: path.resolve(__dirname, ".env"), quiet: true });

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "tests/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["scripts/ai-smoke/**/*.smoke.ts"],
    // One request at a time, so a free-tier per-minute limit isn't hit by the check itself.
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 120_000,
    reporters: ["verbose"],
  },
});
