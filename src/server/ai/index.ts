import "server-only";
import { aiConfig, type AIConfig } from "@/server/env";
import { createGeminiProvider } from "./gemini";
import { createAnthropicProvider } from "./anthropic";
import { createScriptedProvider } from "./scripted";
import type { AIProvider } from "./types";

// Picks the provider from the environment (ADR-042). Returns null when AI is
// not configured on this server; features then show an honest "AI is not set
// up" state instead of a button that can't work.

export type AIRuntime = { config: AIConfig; provider: AIProvider };

const cached = new Map<string, AIRuntime | null>();

/**
 * The runtime for a student's chosen provider (null = the server default).
 * A choice the server doesn't offer falls back to the default.
 */
export function aiRuntime(choice?: string | null): AIRuntime | null {
  const config = aiConfig(choice);
  const key = config?.provider ?? "none";
  if (cached.has(key)) return cached.get(key)!;
  const runtime: AIRuntime | null = !config
    ? null
    : {
        config,
        provider:
          config.provider === "anthropic"
            ? createAnthropicProvider({ apiKey: config.apiKey! })
            : config.provider === "gemini"
              ? createGeminiProvider({ apiKey: config.apiKey! })
              : createScriptedProvider(),
      };
  cached.set(key, runtime);
  return runtime;
}
