import { describe, expect, it } from "vitest";
import { estimateCostMicros, formatUsd, priceFor } from "./pricing";

const part = (model: string, o: Partial<{ inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }> = {}) => ({
  model, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...o,
});

describe("estimateCostMicros", () => {
  it("prices Sonnet 5.5 at $2 in / $10 out per million tokens", () => {
    // 1,000,000 input tokens = $2 = 2,000,000 micro-dollars.
    expect(estimateCostMicros([part("claude-sonnet-5-5", { inputTokens: 1_000_000 })])).toBe(2_000_000);
    expect(estimateCostMicros([part("claude-sonnet-5-5", { outputTokens: 1_000 })])).toBe(10_000);
  });

  it("adds up a fallback reply priced per model", () => {
    const micros = estimateCostMicros([
      part("claude-sonnet-5-5", { inputTokens: 1000, outputTokens: 100 }),
      part("claude-sonnet-5", { inputTokens: 1000, outputTokens: 100 }),
    ]);
    expect(micros).toBe(2 * (2 * 1000 + 10 * 100));
  });

  it("prices cache reads and writes", () => {
    expect(estimateCostMicros([part("claude-sonnet-5-5", { cacheReadTokens: 10_000, cacheWriteTokens: 1_000 })])).toBe(1000 + 2500);
  });

  it("prices an unknown model at the most expensive rate, so the budget stops early", () => {
    expect(priceFor("claude-new-model").known).toBe(false);
    expect(estimateCostMicros([part("claude-new-model", { outputTokens: 1000 })])).toBeGreaterThan(
      estimateCostMicros([part("claude-opus-5-5", { outputTokens: 1000 })]),
    );
  });

  it("rounds up, never down", () => {
    expect(estimateCostMicros([part("claude-haiku-5-5", { inputTokens: 1 })])).toBe(1);
  });
});

describe("Gemini prices (ADR-048)", () => {
  it("are Google's paid prices, not Claude's", () => {
    // Flash-Lite: $0.25 in / $1.50 out per million tokens.
    expect(priceFor("gemini-3.1-flash-lite").known).toBe(true);
    expect(estimateCostMicros([part("gemini-3.1-flash-lite", { inputTokens: 1_000_000 })])).toBe(250_000);
    expect(estimateCostMicros([part("gemini-3.1-flash-lite", { outputTokens: 1_000_000 })])).toBe(1_500_000);
    expect(estimateCostMicros([part("gemini-2.5-flash", { inputTokens: 1_000_000, outputTokens: 1_000_000 })])).toBe(300_000 + 2_500_000);
  });

  it("price an unknown Gemini model at the cautious rate, so the budget stops early", () => {
    expect(priceFor("gemini-9-ultra").known).toBe(false);
    expect(estimateCostMicros([part("gemini-9-ultra", { outputTokens: 1000 })])).toBeGreaterThan(
      estimateCostMicros([part("gemini-3.1-pro-preview", { outputTokens: 1000 })]),
    );
  });
});

describe("formatUsd", () => {
  it("shows small amounts with four decimals", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(1234)).toBe("$0.0012");
    expect(formatUsd(1_230_000)).toBe("$1.23");
  });
});
