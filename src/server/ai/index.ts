import "server-only";
import { aiConfig, type AIConfig } from "@/server/env";
import { createAnthropicProvider } from "./anthropic";
import { createScriptedProvider } from "./scripted";
import type { AIProvider } from "./types";

// Picks the provider from the environment (ADR-042). Returns null when AI is
// not configured on this server; features then show an honest "AI is not set
// up" state instead of a button that can't work.

export type AIRuntime = { config: AIConfig; provider: AIProvider };

let cached: AIRuntime | null | undefined;

export function aiRuntime(): AIRuntime | null {
  if (cached !== undefined) return cached;
  const config = aiConfig();
  if (!config) return (cached = null);
  const provider =
    config.provider === "anthropic"
      ? createAnthropicProvider({ apiKey: config.apiKey! })
      : createScriptedProvider();
  return (cached = { config, provider });
}
