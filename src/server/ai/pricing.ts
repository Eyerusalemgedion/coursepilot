import type { AIUsagePart } from "./types";

// Estimated prices in US dollars per million tokens, used for the monthly
// budget and "Your AI use" (ADR-042). These are estimates: the real bill is on
// the Anthropic Console or Google AI Studio. Update this table when a provider
// changes its prices.
// Checked 2026-12-14 against Anthropic's model list.
//
// cacheWrite = writing a prompt to the 5-minute cache (1.25 x input);
// cacheRead = reading it back. Haiku's cache read price wasn't listed, so it
// uses 0.1 x input, which is on the high side.
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

export const MODEL_PRICES: Record<string, Price> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  // A declined Sonnet 5.5 request can be answered by Sonnet 5 (server-side fallback).
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },

  // Gemini (ADR-048): Google's paid Standard prices, checked 2026-12-16 at
  // https://ai.google.dev/gemini-api/docs/pricing. On the free tier Google
  // charges nothing, but CoursePilot still estimates at these prices so the
  // monthly budget keeps meaning something (and matches a later paid key).
  // Output includes thinking tokens. Pro models cost about twice as much for
  // prompts over 200k tokens; CoursePilot's requests stay far below that.
  // Context-cache storage per hour isn't used by CoursePilot.
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5, cacheRead: 0.025, cacheWrite: 0.25 },
  "gemini-3.5-flash": { input: 1.5, output: 9, cacheRead: 0.15, cacheWrite: 1.5 },
  "gemini-3-flash-preview": { input: 0.5, output: 3, cacheRead: 0.05, cacheWrite: 0.5 },
  "gemini-3.1-pro-preview": { input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2 },
  "gemini-2.5-pro": { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 1.25 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 },
  "gemini-2.5-flash-lite": { input: 0.1, output: 0.4, cacheRead: 0.01, cacheWrite: 0.1 },
};

// A model missing from the table (e.g. a new fallback model) is priced at the
// most expensive current model, so the budget errs on the side of stopping early.
export const UNKNOWN_MODEL_PRICE: Price = { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 };

export function priceFor(model: string): { price: Price; known: boolean } {
  const price = MODEL_PRICES[model];
  return price ? { price, known: true } : { price: UNKNOWN_MODEL_PRICE, known: false };
}

/** Estimated cost in millionths of a dollar ($1 = 1,000,000), rounded up. */
export function estimateCostMicros(parts: AIUsagePart[]): number {
  let micros = 0;
  for (const part of parts) {
    const { price } = priceFor(part.model);
    // Price per million tokens x tokens / 1,000,000 dollars = price x tokens micro-dollars.
    micros +=
      price.input * part.inputTokens +
      price.output * part.outputTokens +
      price.cacheRead * part.cacheReadTokens +
      price.cacheWrite * part.cacheWriteTokens;
  }
  return Math.ceil(micros);
}

/** "$0.0123" for small amounts, "$1.23" otherwise. */
export function formatUsd(micros: number): string {
  const dollars = micros / 1_000_000;
  if (dollars === 0) return "$0.00";
  if (dollars < 0.01) return `$${dollars.toFixed(4)}`;
  return `$${dollars.toFixed(2)}`;
}
