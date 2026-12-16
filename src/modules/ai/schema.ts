import * as z from "zod";

// Why an AI request didn't produce an answer. Each has one plain message,
// shown wherever an AI button is (ADR-042). Provider error text is never shown.
export const AI_BLOCK_REASONS = [
  "not_configured",
  "off",
  "daily_limit",
  "budget",
  "refused",
  "truncated",
  "busy",
  "provider_error",
] as const;

export type AIBlockReason = (typeof AI_BLOCK_REASONS)[number];

export const AI_BLOCK_MESSAGES: Record<AIBlockReason, string> = {
  not_configured: "AI isn't set up on this server, so nothing was sent.",
  off: "AI is off for your account. Turn it on in Settings to use it.",
  daily_limit: "You've reached today's AI limit. It resets at midnight in your time zone.",
  budget: "CoursePilot has reached this month's AI spending limit, so AI is paused until next month.",
  refused: "The AI declined this request, so there is no answer.",
  truncated: "The AI's answer was cut off before it finished, so it wasn't used.",
  busy: "The AI service is busy right now. Please try again in a minute.",
  provider_error: "The AI request failed. Nothing was changed. Please try again later.",
};

// Settings switch: the form sends "on" or "off".
export const SetAIEnabledSchema = z.enum(["on", "off"], { error: "Please choose on or off." }).transform((v) => v === "on");

// Settings provider choice (ADR-048): only real providers; the service also checks the server offers it.
export const SetAIProviderSchema = z.enum(["anthropic", "gemini"], { error: "Please choose a provider." });

export const AI_PROVIDER_LABELS: Record<string, string> = { anthropic: "Anthropic (Claude)", gemini: "Google (Gemini)", scripted: "Scripted test replies" };
