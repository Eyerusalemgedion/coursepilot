import { describe, expect, it } from "vitest";
import { aiConfig, availableAIProviders, parseEnv } from "./env";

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

describe("Gemini settings (ADR-048)", () => {
  const gkey = "AIzaSyTEST-not-a-real-key-0123456789abcd";
  const akey = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz";

  it("default to the Flash-Lite model and never switch the server's provider on their own", () => {
    const e = parseEnv({ ...valid, GEMINI_API_KEY: gkey });
    expect(e.GEMINI_MODEL).toBe("gemini-3.1-flash-lite");
    // A Gemini key alone does not turn AI on: AI_PROVIDER stays "none".
    expect(e.AI_PROVIDER).toBe("none");
  });

  it("need a key and a monthly budget for Gemini, like Anthropic", () => {
    expect(() => parseEnv({ ...valid, AI_PROVIDER: "gemini", AI_MONTHLY_BUDGET_USD: "5" })).toThrow(/GEMINI_API_KEY/);
    expect(() => parseEnv({ ...valid, AI_PROVIDER: "gemini", GEMINI_API_KEY: gkey })).toThrow(/AI_MONTHLY_BUDGET_USD/);
    expect(parseEnv({ ...valid, AI_PROVIDER: "gemini", GEMINI_API_KEY: gkey, AI_MONTHLY_BUDGET_USD: "2" }).AI_PROVIDER).toBe("gemini");
  });

  it("reject a malformed key or model, without echoing the key", () => {
    let message = "";
    try {
      parseEnv({ ...valid, GEMINI_API_KEY: "short key!" });
    } catch (e) {
      message = String(e);
    }
    expect(message).toMatch(/GEMINI_API_KEY/);
    expect(message).not.toContain("short key!");
    expect(() => parseEnv({ ...valid, GEMINI_MODEL: "claude-sonnet-5-5" })).toThrow(/GEMINI_MODEL/);
    expect(() => parseEnv({ ...valid, GEMINI_MODEL: "gemini 3" })).toThrow(/GEMINI_MODEL/);
  });

  it("accept both keys together, with Anthropic still the default when chosen", () => {
    const e = parseEnv({ ...valid, AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: akey, GEMINI_API_KEY: gkey, AI_MONTHLY_BUDGET_USD: "5" });
    expect([e.AI_PROVIDER, e.AI_MODEL, e.GEMINI_MODEL]).toEqual(["anthropic", "claude-sonnet-5-5", "gemini-3.1-flash-lite"]);
  });

  it("offer each provider that has a key, and give a student their choice only if offered", () => {
    const both = parseEnv({ ...valid, AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: akey, GEMINI_API_KEY: gkey, AI_MONTHLY_BUDGET_USD: "5" });
    expect(availableAIProviders(both)).toEqual(["anthropic", "gemini"]);
    expect(aiConfig(null, both)).toMatchObject({ provider: "anthropic", model: "claude-sonnet-5-5", apiKey: akey });
    expect(aiConfig("gemini", both)).toMatchObject({ provider: "gemini", model: "gemini-3.1-flash-lite", apiKey: gkey, monthlyBudgetMicros: 5_000_000 });

    const anthropicOnly = parseEnv({ ...valid, AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: akey, AI_MONTHLY_BUDGET_USD: "5" });
    expect(availableAIProviders(anthropicOnly)).toEqual(["anthropic"]);
    // A stale choice falls back to the server's default instead of failing.
    expect(aiConfig("gemini", anthropicOnly)?.provider).toBe("anthropic");

    const off = parseEnv({ ...valid, GEMINI_API_KEY: gkey });
    expect(availableAIProviders(off)).toEqual([]);
    expect(aiConfig("gemini", off)).toBeNull();
    expect(availableAIProviders(parseEnv({ ...valid, AI_PROVIDER: "scripted" }))).toEqual(["scripted"]);
  });
});
