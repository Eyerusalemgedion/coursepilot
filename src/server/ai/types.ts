// The provider-independent shape of an AI request and reply (ADR-009, ADR-042).
// Feature code and the AI service only ever see these types; each provider
// adapter translates them to and from its own SDK. Nothing here is specific
// to Anthropic.

export type AIEffort = "low" | "medium" | "high";

// A tool the model may call (A5). Tools are read-only lookups CoursePilot runs
// itself, as the signed-in student; the model only asks for them.
export type AITool = { name: string; description: string; inputSchema: Record<string, unknown> };
export type AIToolCall = { id: string; name: string; input: unknown };
export type AIToolResult = { type: "tool_result"; toolUseId: string; content: string; isError?: boolean };

// A message is plain text, or (in a tool loop) the results of the model's tool
// calls (user) and the model's own turn passed back unchanged (assistant).
// `providerContent` is opaque: only the adapter that produced it reads it.
export type AIMessage =
  | { role: "user"; content: string | AIToolResult[] }
  | { role: "assistant"; content: string | { providerContent: unknown } };

/** A message as plain text: for size estimates, logs-free checks and tests. */
export function messageText(m: AIMessage): string {
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content)) return m.content.map((r) => r.content).join("\n");
  return JSON.stringify((m.content as { providerContent: unknown }).providerContent ?? "");
}

export type AIRequestInput = {
  // Instructions from CoursePilot. Never contains the student's own content.
  system: string;
  // The conversation. Student content (notes, files) goes here, clearly marked
  // as material to work on, never as instructions (see docs/AI_FOUNDATION.md §4).
  messages: AIMessage[];
  maxOutputTokens: number;
  effort: AIEffort;
  // When set, the reply must be JSON matching this JSON Schema.
  jsonSchema?: Record<string, unknown>;
  // Tools the model may call; its reply then has `toolCalls` (A5).
  tools?: AITool[];
};

// Tokens used by one model while answering. A reply can have several parts
// when the provider handed a declined request to a fallback model.
export type AIUsagePart = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

export type AIStopReason = "done" | "tool_use" | "max_tokens" | "refusal" | "other";

export type AIReply = {
  text: string;
  stopReason: AIStopReason;
  // The model that wrote the final answer.
  model: string;
  usage: AIUsagePart[];
  // Tool calls the model asked for (stopReason "tool_use"), and its whole turn
  // in the provider's own form, to send back unchanged in the next request.
  toolCalls?: AIToolCall[];
  providerContent?: unknown;
};

// Failures a feature can explain to the student without showing provider text.
export type AIErrorCode = "auth" | "rate_limited" | "overloaded" | "timeout" | "bad_request" | "network" | "unknown";

export class AIProviderError extends Error {
  constructor(
    readonly code: AIErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AIProviderError";
  }
}

export interface AIProvider {
  readonly name: string;
  generate(model: string, input: AIRequestInput): Promise<AIReply>;
}
