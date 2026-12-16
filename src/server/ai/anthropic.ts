import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaMessage,
  BetaMessageParam,
  BetaTool,
  MessageCreateParamsNonStreaming as BetaMessageCreateParamsNonStreaming,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { AIProviderError, type AIMessage, type AIProvider, type AIReply, type AIRequestInput, type AIStopReason, type AIToolResult, type AIUsagePart } from "./types";

// The only file that imports the Anthropic SDK (ADR-009, ADR-042). It turns a
// provider-independent request into a Messages API call and the reply back
// into an AIReply. Feature code never sees SDK types.

// Server-side fallback: if the model declines a request for safety reasons,
// the API retries it on a suitable fallback model inside the same call, and
// usage.iterations says which model used which tokens.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export type AnthropicOptions = {
  apiKey: string;
  // Tests pass a fake fetch so no request leaves the machine.
  fetch?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
};

function toAnthropicMessage(m: AIMessage): BetaMessageParam {
  if (typeof m.content === "string") return { role: m.role, content: m.content };
  if (m.role === "assistant") {
    // The model's own earlier turn (text, thinking and tool_use blocks), passed back unchanged as the API requires.
    return { role: "assistant", content: (m.content as { providerContent: unknown }).providerContent } as BetaMessageParam;
  }
  return {
    role: "user",
    content: (m.content as AIToolResult[]).map((r) => ({ type: "tool_result" as const, tool_use_id: r.toolUseId, content: r.content, ...(r.isError ? { is_error: true } : {}) })),
  };
}

export function buildAnthropicParams(model: string, input: AIRequestInput): BetaMessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: input.maxOutputTokens,
    system: input.system,
    messages: input.messages.map(toAnthropicMessage),
    ...(input.tools?.length
      ? { tools: input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema as BetaTool.InputSchema })) }
      : {}),
    output_config: {
      effort: input.effort,
      ...(input.jsonSchema ? { format: { type: "json_schema" as const, schema: input.jsonSchema } } : {}),
    },
    betas: [FALLBACK_BETA],
    fallbacks: "default",
  };
}

function stopReason(reason: BetaMessage["stop_reason"]): AIStopReason {
  if (reason === "end_turn" || reason === "stop_sequence") return "done";
  if (reason === "tool_use") return "tool_use";
  if (reason === "max_tokens") return "max_tokens";
  if (reason === "refusal") return "refusal";
  return "other";
}

export function usageParts(message: BetaMessage, requestedModel: string): AIUsagePart[] {
  const iterations = message.usage.iterations ?? [];
  const parts: AIUsagePart[] = [];
  for (const it of iterations) {
    if (!("input_tokens" in it)) continue;
    const model = "model" in it && typeof it.model === "string" ? it.model : requestedModel;
    parts.push({
      model,
      inputTokens: it.input_tokens ?? 0,
      outputTokens: it.output_tokens ?? 0,
      cacheReadTokens: it.cache_read_input_tokens ?? 0,
      cacheWriteTokens: it.cache_creation_input_tokens ?? 0,
    });
  }
  if (parts.length > 0) return parts;
  return [
    {
      model: message.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    },
  ];
}

export function toAIReply(message: BetaMessage, requestedModel: string): AIReply {
  const text = message.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
  const toolCalls = message.content
    .filter((b): b is Extract<typeof b, { type: "tool_use" }> => b.type === "tool_use")
    .map((b) => ({ id: b.id, name: b.name, input: b.input }));
  return {
    text,
    stopReason: stopReason(message.stop_reason),
    model: message.model,
    usage: usageParts(message, requestedModel),
    toolCalls,
    providerContent: message.content,
  };
}

function toProviderError(error: unknown): AIProviderError {
  // Most specific first. Provider messages are logged on the server, never shown.
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AIProviderError("auth", "The AI provider rejected the API key.");
  }
  if (error instanceof Anthropic.RateLimitError) return new AIProviderError("rate_limited", "The AI provider is rate limiting requests.");
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new AIProviderError("timeout", "The AI provider took too long to answer.");
  if (error instanceof Anthropic.APIConnectionError) return new AIProviderError("network", "Could not reach the AI provider.");
  if (error instanceof Anthropic.BadRequestError) return new AIProviderError("bad_request", "The AI provider refused the request format.");
  if (error instanceof Anthropic.InternalServerError) return new AIProviderError("overloaded", "The AI provider is busy or unavailable.");
  return new AIProviderError("unknown", "The AI request failed.");
}

export function createAnthropicProvider(options: AnthropicOptions): AIProvider {
  const client = new Anthropic({
    apiKey: options.apiKey,
    fetch: options.fetch,
    // A student is waiting on the page; give up rather than hang.
    timeout: options.timeoutMs ?? 60_000,
    // The SDK retries rate limits and overloads itself; keep it short.
    maxRetries: options.maxRetries ?? 1,
  });
  return {
    name: "anthropic",
    async generate(model, input) {
      try {
        const message = await client.beta.messages.create(buildAnthropicParams(model, input));
        return toAIReply(message, model);
      } catch (error) {
        const mapped = toProviderError(error);
        console.error(`AI request failed (${mapped.code})`, error instanceof Error ? error.message : error);
        throw mapped;
      }
    },
  };
}
