import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("accepts a complete configuration", () => {
    expect(parseEnv(valid).NODE_ENV).toBe("development");
  });

  it("rejects a short auth secret with a helpful message", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "short" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it("rejects a missing database URL", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });
});

describe("Telegram settings", () => {
  const telegram = {
    TELEGRAM_BOT_TOKEN: "123456789:AAH-abcdefghijklmnopqrstuvwxyz0123",
    TELEGRAM_BOT_USERNAME: "CoursePilotBot",
    TELEGRAM_WEBHOOK_SECRET: "s".repeat(40),
  };

  it("are optional, but all three or none", () => {
    expect(parseEnv(valid).TELEGRAM_BOT_TOKEN).toBeUndefined();
    expect(parseEnv({ ...valid, ...telegram }).TELEGRAM_BOT_USERNAME).toBe("CoursePilotBot");
    expect(() => parseEnv({ ...valid, TELEGRAM_BOT_TOKEN: telegram.TELEGRAM_BOT_TOKEN })).toThrow(/or none of them/);
  });

  it("reject a malformed token or a short webhook secret", () => {
    expect(() => parseEnv({ ...valid, ...telegram, TELEGRAM_BOT_TOKEN: "not-a-token" })).toThrow(/TELEGRAM_BOT_TOKEN/);
    expect(() => parseEnv({ ...valid, ...telegram, TELEGRAM_WEBHOOK_SECRET: "short" })).toThrow(/TELEGRAM_WEBHOOK_SECRET/);
  });
});

describe("AI settings (ADR-042)", () => {
  const key = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz";

  it("default to no AI, Sonnet 5.5 and 50 requests a day", () => {
    const e = parseEnv(valid);
    expect(e.AI_PROVIDER).toBe("none");
    expect(e.AI_MODEL).toBe("claude-sonnet-5-5");
    expect(e.AI_DAILY_LIMIT).toBe(50);
  });

  it("need a key and a monthly budget for Anthropic, so spending is never unlimited", () => {
    expect(() => parseEnv({ ...valid, AI_PROVIDER: "anthropic", AI_MONTHLY_BUDGET_USD: "5" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => parseEnv({ ...valid, AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: key })).toThrow(/AI_MONTHLY_BUDGET_USD/);
    expect(parseEnv({ ...valid, AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: key, AI_MONTHLY_BUDGET_USD: "5" }).AI_MONTHLY_BUDGET_USD).toBe(5);
  });

  it("refuse scripted replies in production unless a test flag says so", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "production", AI_PROVIDER: "scripted" })).toThrow(/development and tests only/);
    expect(parseEnv({ ...valid, NODE_ENV: "production", AI_PROVIDER: "scripted", AI_SCRIPTED_FOR_TESTS: "true" }).AI_PROVIDER).toBe("scripted");
  });

  it("reject a malformed key, model or limit", () => {
    expect(() => parseEnv({ ...valid, ANTHROPIC_API_KEY: "abc" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => parseEnv({ ...valid, AI_MODEL: "gpt-5" })).toThrow(/AI_MODEL/);
    expect(() => parseEnv({ ...valid, AI_DAILY_LIMIT: "0" })).toThrow(/AI_DAILY_LIMIT/);
  });
});
