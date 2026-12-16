import "server-only";
import { ApiError, FinishReason, GoogleGenAI, ThinkingLevel, type Content, type GenerateContentConfig, type GenerateContentResponse, type Part } from "@google/genai";
import { AIProviderError, type AIMessage, type AIProvider, type AIReply, type AIRequestInput, type AIStopReason, type AIToolCall, type AIToolResult, type AIUsagePart } from "./types";

// The only file that imports Google's Gemini SDK (ADR-009, ADR-048). Same job
// as anthropic.ts: turn a provider-independent request into a generateContent
// call and the reply back into an AIReply. Feature code never sees SDK types,
// so every feature (summaries, topic suggestions, the assistant) works with
// either provider unchanged.

export type GeminiOptions = {
  apiKey: string;
  // Tests pass a fake fetch so no request leaves the machine.
  fetch?: typeof fetch;
  timeoutMs?: number;
  // Total tries including the first; the SDK retries 429 and 5xx itself.
  attempts?: number;
};

/** Gemini 3 and later take a thinking level; 2.5 models keep their own default. */
function thinkingConfig(model: string, effort: AIRequestInput["effort"]): GenerateContentConfig["thinkingConfig"] | undefined {
  if (!/^gemini-([3-9]|\d{2,})/.test(model)) return undefined;
  const level = effort === "low" ? ThinkingLevel.LOW : effort === "medium" ? ThinkingLevel.MEDIUM : ThinkingLevel.HIGH;
  return { thinkingLevel: level };
}

/** A tool call's id as the rest of CoursePilot sees it. Gemini may omit ids, so the position stands in. */
export function callId(part: Part, index: number): string {
  return part.functionCall?.id || `gemini-call-${index}-${part.functionCall?.name ?? "unknown"}`;
}

/**
 * The conversation in Gemini's form. An earlier model turn is sent back
 * unchanged (its parts carry thought signatures, which the API needs on the
 * next request). Tool results become functionResponse parts; Gemini wants the
 * function's name with each, so it is looked up from the call it answers.
 */
export function toGeminiContents(messages: AIMessage[]): Content[] {
  const names = new Map<string, string>();
  return messages.map((m): Content => {
    if (m.role === "assistant") {
      if (typeof m.content === "string") return { role: "model", parts: [{ text: m.content }] };
      const parts = ((m.content as { providerContent: unknown }).providerContent ?? []) as Part[];
      parts.filter((p) => p.functionCall).forEach((p, i) => names.set(callId(p, i), p.functionCall!.name ?? ""));
      return { role: "model", parts };
    }
    if (typeof m.content === "string") return { role: "user", parts: [{ text: m.content }] };
    return {
      role: "user",
      parts: (m.content as AIToolResult[]).map((r) => ({
        functionResponse: {
          ...(r.toolUseId.startsWith("gemini-call-") ? {} : { id: r.toolUseId }),
          name: names.get(r.toolUseId) ?? "unknown",
          response: r.isError ? { error: r.content } : { output: r.content },
        },
      })),
    };
  });
}

export function buildGeminiRequest(model: string, input: AIRequestInput) {
  const thinking = thinkingConfig(model, input.effort);
  const config: GenerateContentConfig = {
    systemInstruction: input.system,
    maxOutputTokens: input.maxOutputTokens,
    ...(thinking ? { thinkingConfig: thinking } : {}),
    ...(input.jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: input.jsonSchema } : {}),
    ...(input.tools?.length
      ? { tools: [{ functionDeclarations: input.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.inputSchema })) }] }
      : {}),
  };
  return { model, contents: toGeminiContents(input.messages), config };
}

const BLOCKED = new Set<string>([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.LANGUAGE,
]);

function stopReason(finish: string | undefined, calls: number, promptBlocked: boolean): AIStopReason {
  if (promptBlocked) return "refusal";
  if (calls > 0) return "tool_use";
  if (finish === FinishReason.STOP) return "done";
  if (finish === FinishReason.MAX_TOKENS) return "max_tokens";
  if (finish && BLOCKED.has(finish)) return "refusal";
  return "other";
}

/**
 * Tokens for the cost estimate. Gemini counts cached tokens inside the prompt
 * count and bills thinking as output, so: input = prompt - cached,
 * cacheRead = cached, output = answer + thinking.
 */
export function geminiUsage(response: GenerateContentResponse, requestedModel: string): AIUsagePart[] {
  const u = response.usageMetadata ?? {};
  const cached = u.cachedContentTokenCount ?? 0;
  return [
    {
      model: requestedModel,
      inputTokens: Math.max(0, (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0) - cached),
      outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
      cacheReadTokens: cached,
      cacheWriteTokens: 0,
    },
  ];
}

export function toGeminiReply(response: GenerateContentResponse, requestedModel: string): AIReply {
  const candidate = response.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  // Thought summaries are never part of the answer.
  const text = parts
    .filter((p) => typeof p.text === "string" && !p.thought)
    .map((p) => p.text)
    .join("");
  const toolCalls: AIToolCall[] = parts
    .filter((p) => p.functionCall)
    .map((p, i) => ({ id: callId(p, i), name: p.functionCall!.name ?? "", input: p.functionCall!.args ?? {} }));
  return {
    text,
    stopReason: stopReason(candidate?.finishReason, toolCalls.length, !!response.promptFeedback?.blockReason),
    // The model the student asked for: the API answers with that model (no fallback), modelVersion can carry a dated variant.
    model: requestedModel,
    usage: geminiUsage(response, requestedModel),
    toolCalls,
    providerContent: parts,
  };
}

export function toGeminiError(error: unknown): AIProviderError {
  // Provider messages are logged on the server, never shown to the student.
  if (error instanceof ApiError) {
    // Google answers a wrong or revoked key with 400 API_KEY_INVALID, not 401.
    if (error.status === 401 || error.status === 403 || (error.status === 400 && /API_KEY_INVALID|API key not valid/i.test(error.message)))
      return new AIProviderError("auth", "The Gemini API key was rejected.");
    if (error.status === 429) return new AIProviderError("rate_limited", "Gemini is rate limiting requests (free-tier quota or per-minute limit).");
    if (error.status === 408 || error.status === 504) return new AIProviderError("timeout", "Gemini took too long to answer.");
    if (error.status === 400 || error.status === 404) return new AIProviderError("bad_request", "Gemini refused the request format or model name.");
    if (error.status >= 500) return new AIProviderError("overloaded", "Gemini is busy or unavailable.");
  }
  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError" || /timed? ?out/i.test(error.message)) return new AIProviderError("timeout", "Gemini took too long to answer.");
    if (error.name === "TypeError" && /fetch/i.test(error.message)) return new AIProviderError("network", "Could not reach Gemini.");
  }
  return new AIProviderError("unknown", "The AI request failed.");
}

/** Never let the key end up in a log line, whatever the SDK puts in a message. */
export function redact(text: string, apiKey: string): string {
  return apiKey ? text.split(apiKey).join("[redacted]") : text;
}

export function createGeminiProvider(options: GeminiOptions): AIProvider {
  const client = new GoogleGenAI({
    apiKey: options.apiKey,
    httpOptions: {
      // A student is waiting on the page; give up rather than hang.
      timeout: options.timeoutMs ?? 60_000,
      retryOptions: { attempts: options.attempts ?? 2 },
      ...(options.fetch ? { fetch: options.fetch } : {}),
    },
  });
  return {
    name: "gemini",
    async generate(model, input) {
      try {
        const response = await client.models.generateContent(buildGeminiRequest(model, input));
        return toGeminiReply(response, model);
      } catch (error) {
        const mapped = toGeminiError(error);
        const detail = error instanceof Error ? error.message : String(error);
        console.error(`AI request failed (${mapped.code})`, redact(detail, options.apiKey));
        throw mapped;
      }
    },
  };
}
