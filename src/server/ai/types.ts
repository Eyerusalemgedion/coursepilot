// The provider-independent shape of an AI request and reply (ADR-009, ADR-042).
// Feature code and the AI service only ever see these types; each provider
// adapter translates them to and from its own SDK. Nothing here is specific
// to Anthropic.

export type AIEffort = "low" | "medium" | "high";

export type AIMessage = { role: "user" | "assistant"; content: string };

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

export type AIStopReason = "done" | "max_tokens" | "refusal" | "other";

export type AIReply = {
  text: string;
  stopReason: AIStopReason;
  // The model that wrote the final answer.
  model: string;
  usage: AIUsagePart[];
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
