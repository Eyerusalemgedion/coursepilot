import { afterEach, describe, expect, it, vi } from "vitest";
import { buildGeminiRequest, createGeminiProvider, redact, toGeminiContents } from "./gemini";
import { AIProviderError, type AIRequestInput } from "./types";

// No request leaves the machine: the SDK is given a fake fetch that records
// what would have been sent and answers like the Gemini REST API
// (generateContent). All content is made up (ADR-048: synthetic data only).

const KEY = "AIzaSyTEST-not-a-real-key-0123456789abcd";

const input: AIRequestInput = {
  system: "Reply with OK",
  messages: [{ role: "user", content: "hello" }],
  maxOutputTokens: 200,
  effort: "low",
};

type Call = { url: string; headers: Headers; body: Record<string, unknown> };

function fakeFetch(...answers: (() => Response)[]) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? "{}")) });
    return (answers[Math.min(calls.length - 1, answers.length - 1)])();
  }) as typeof fetch;
  return { fn, calls };
}

const json = (status: number, body: unknown) => () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const reply = (parts: unknown[], o: Record<string, unknown> = {}) => ({
  candidates: [{ content: { role: "model", parts }, finishReason: "STOP", index: 0 }],
  usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3, totalTokenCount: 15 },
  modelVersion: "gemini-3.1-flash-lite",
  ...o,
});

const provider = (fn: typeof fetch, extra: { timeoutMs?: number } = {}) =>
  createGeminiProvider({ apiKey: KEY, fetch: fn, attempts: 1, ...extra });

afterEach(() => vi.restoreAllMocks());

describe("Gemini adapter: requests", () => {
  it("sends the system prompt, limit and thinking level, with the key in a header (never the URL)", async () => {
    const { fn, calls } = fakeFetch(json(200, reply([{ text: "OK" }])));
    const answer = await provider(fn).generate("gemini-3.1-flash-lite", input);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("models/gemini-3.1-flash-lite:generateContent");
    expect(calls[0].url).not.toContain(KEY);
    expect(calls[0].headers.get("x-goog-api-key")).toBe(KEY);
    expect(calls[0].body).toMatchObject({
      contents: [{ role: "user", parts: [{ text: "hello" }] }],
      systemInstruction: { parts: [{ text: "Reply with OK" }] },
      generationConfig: { maxOutputTokens: 200, thinkingConfig: { thinkingLevel: "LOW" } },
    });
    expect(answer).toEqual({
      text: "OK",
      stopReason: "done",
      model: "gemini-3.1-flash-lite",
      usage: [{ model: "gemini-3.1-flash-lite", inputTokens: 12, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 }],
      toolCalls: [],
      providerContent: [{ text: "OK" }],
    });
  });

  it("maps effort to a thinking level on Gemini 3, and leaves 2.5 models on their default", () => {
    expect(buildGeminiRequest("gemini-3.5-flash", { ...input, effort: "high" }).config.thinkingConfig).toEqual({ thinkingLevel: "HIGH" });
    expect(buildGeminiRequest("gemini-3.5-flash", { ...input, effort: "medium" }).config.thinkingConfig).toEqual({ thinkingLevel: "MEDIUM" });
    expect(buildGeminiRequest("gemini-2.5-flash", input).config).not.toHaveProperty("thinkingConfig");
  });

  it("asks for JSON matching a schema when one is given (summaries, topic suggestions)", () => {
    const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false };
    const config = buildGeminiRequest("gemini-3.1-flash-lite", { ...input, jsonSchema: schema }).config;
    expect(config.responseMimeType).toBe("application/json");
    expect(config.responseJsonSchema).toEqual(schema);
    expect(buildGeminiRequest("gemini-3.1-flash-lite", input).config).not.toHaveProperty("responseMimeType");
  });
});

describe("Gemini adapter: tool calls (assistant)", () => {
  const tools = [{ name: "search", description: "Search records", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } }];

  it("declares tools, returns calls and sends the model's turn back unchanged with named results", async () => {
    const turn = [
      { text: "Let me look.", thought: true },
      { functionCall: { id: "call_a", name: "search", args: { query: "recursion" } }, thoughtSignature: "c2ln" },
      { functionCall: { name: "list_entries", args: {} } },
    ];
    const { fn, calls } = fakeFetch(json(200, reply(turn)));
    const answer = await provider(fn).generate("gemini-3.1-flash-lite", { ...input, tools });

    expect(calls[0].body.tools).toEqual([{ functionDeclarations: [{ name: "search", description: "Search records", parametersJsonSchema: tools[0].inputSchema }] }]);
    expect(answer.stopReason).toBe("tool_use");
    // The thought summary is not part of the answer text.
    expect(answer.text).toBe("");
    expect(answer.toolCalls).toEqual([
      { id: "call_a", name: "search", input: { query: "recursion" } },
      // Gemini may leave out ids; the position and name stand in.
      { id: "gemini-call-1-list_entries", name: "list_entries", input: {} },
    ]);

    const contents = toGeminiContents([
      { role: "user", content: "hello" },
      { role: "assistant", content: { providerContent: answer.providerContent } },
      {
        role: "user",
        content: [
          { type: "tool_result", toolUseId: "call_a", content: "<results/>" },
          { type: "tool_result", toolUseId: "gemini-call-1-list_entries", content: "bad input", isError: true },
        ],
      },
    ]);
    // Thought signatures travel back untouched: the API rejects a changed turn.
    expect(contents[1]).toEqual({ role: "model", parts: turn });
    expect(contents[2]).toEqual({
      role: "user",
      parts: [
        { functionResponse: { id: "call_a", name: "search", response: { output: "<results/>" } } },
        { functionResponse: { name: "list_entries", response: { error: "bad input" } } },
      ],
    });
  });
});

describe("Gemini adapter: replies", () => {
  it("counts cached tokens apart and thinking as output", async () => {
    const usageMetadata = { promptTokenCount: 1000, cachedContentTokenCount: 400, toolUsePromptTokenCount: 50, candidatesTokenCount: 30, thoughtsTokenCount: 70 };
    const { fn } = fakeFetch(json(200, reply([{ text: "OK" }], { usageMetadata })));
    const answer = await provider(fn).generate("gemini-3.1-flash-lite", input);
    expect(answer.usage).toEqual([{ model: "gemini-3.1-flash-lite", inputTokens: 650, outputTokens: 100, cacheReadTokens: 400, cacheWriteTokens: 0 }]);
  });

  it.each([
    ["MAX_TOKENS", "max_tokens"],
    ["SAFETY", "refusal"],
    ["RECITATION", "refusal"],
    ["PROHIBITED_CONTENT", "refusal"],
    ["MALFORMED_FUNCTION_CALL", "other"],
  ])("reports finish reason %s as %s", async (finishReason, expected) => {
    const body = { ...reply([{ text: "partial" }]), candidates: [{ content: { role: "model", parts: [{ text: "partial" }] }, finishReason }] };
    const { fn } = fakeFetch(json(200, body));
    expect((await provider(fn).generate("gemini-3.1-flash-lite", input)).stopReason).toBe(expected);
  });

  it("reports a blocked prompt (no candidates) as a refusal with no text", async () => {
    const { fn } = fakeFetch(json(200, { promptFeedback: { blockReason: "SAFETY" }, usageMetadata: { promptTokenCount: 5 } }));
    const answer = await provider(fn).generate("gemini-3.1-flash-lite", input);
    expect(answer.stopReason).toBe("refusal");
    expect(answer.text).toBe("");
  });
});

describe("Gemini adapter: errors, timeouts and rate limits", () => {
  const apiError = (status: number, message: string) =>
    json(status, { error: { code: status, message, status: "X" } });

  it.each([
    [401, "auth"],
    [403, "auth"],
    [429, "rate_limited"],
    [400, "bad_request"],
    [404, "bad_request"],
    [500, "overloaded"],
    [503, "overloaded"],
    [504, "timeout"],
  ])("turns HTTP %i into a %s error without leaking provider text", async (status, code) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { fn } = fakeFetch(apiError(status, "secret provider detail"));
    const error = await provider(fn).generate("gemini-3.1-flash-lite", input).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AIProviderError);
    expect((error as AIProviderError).code).toBe(code);
    expect((error as AIProviderError).message).not.toContain("secret provider detail");
  });

  it("reports Google's 400 for a wrong key as an auth error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { fn } = fakeFetch(json(400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }));
    const error = await provider(fn).generate("gemini-3.1-flash-lite", input).catch((e: unknown) => e);
    expect((error as AIProviderError).code).toBe("auth");
  });

  it("gives up on a request that hangs past the timeout", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const hang = ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("The operation was aborted."), { name: "AbortError" })));
      })) as typeof fetch;
    const error = await provider(hang, { timeoutMs: 50 }).generate("gemini-3.1-flash-lite", input).catch((e: unknown) => e);
    expect((error as AIProviderError).code).toBe("timeout");
  });

  it("reports an unreachable server as a network error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const error = await provider(down).generate("gemini-3.1-flash-lite", input).catch((e: unknown) => e);
    expect((error as AIProviderError).code).toBe("network");
  });

  it("retries a rate-limited request when retries are on, then succeeds", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { fn, calls } = fakeFetch(apiError(429, "quota"), json(200, reply([{ text: "OK" }])));
    const answer = await createGeminiProvider({ apiKey: KEY, fetch: fn, attempts: 2 }).generate("gemini-3.1-flash-lite", input);
    expect(calls).toHaveLength(2);
    expect(answer.text).toBe("OK");
  });

  it("never writes the API key to the log, even if the provider echoes it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { fn } = fakeFetch(apiError(400, `API key ${KEY} is not valid for this model`));
    await provider(fn).generate("gemini-3.1-flash-lite", input).catch(() => {});
    const logged = log.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("bad_request");
    expect(logged).not.toContain(KEY);
    expect(redact(`key=${KEY}`, KEY)).toBe("key=[redacted]");
  });
});
