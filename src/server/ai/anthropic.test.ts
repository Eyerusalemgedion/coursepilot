import { describe, expect, it } from "vitest";
import { buildAnthropicParams, createAnthropicProvider } from "./anthropic";
import { AIProviderError, type AIRequestInput } from "./types";

// No request leaves the machine: the SDK is given a fake fetch that records
// what would have been sent and answers like the Messages API.

const input: AIRequestInput = {
  system: "Reply with OK",
  messages: [{ role: "user", content: "hello" }],
  maxOutputTokens: 200,
  effort: "low",
};

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

const message = (o: Record<string, unknown> = {}) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-sonnet-5-5",
  content: [{ type: "text", text: "OK" }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 12, output_tokens: 3, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  ...o,
});

describe("Anthropic adapter", () => {
  it("sends the model, effort, limit and server-side fallback", async () => {
    const { fn, calls } = fakeFetch(200, message());
    const provider = createAnthropicProvider({ apiKey: "sk-ant-test-key-test-key-test-key", fetch: fn, maxRetries: 0 });
    const reply = await provider.generate("claude-sonnet-5-5", input);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/v1/messages");
    expect(calls[0].headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(calls[0].body).toMatchObject({
      model: "claude-sonnet-5-5",
      max_tokens: 200,
      system: "Reply with OK",
      output_config: { effort: "low" },
      fallbacks: "default",
    });
    expect(calls[0].body).not.toHaveProperty("thinking");
    expect(reply).toEqual({
      text: "OK",
      stopReason: "done",
      model: "claude-sonnet-5-5",
      usage: [{ model: "claude-sonnet-5-5", inputTokens: 12, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 }],
      toolCalls: [],
      providerContent: [{ type: "text", text: "OK" }],
    });
  });

  it("sends tools, passes the model's turn back unchanged and returns its tool calls (A5)", async () => {
    const turn = [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "tool_use", id: "toolu_1", name: "search", input: { query: "recursion" } },
    ];
    const { fn, calls } = fakeFetch(200, message({ content: turn, stop_reason: "tool_use" }));
    const provider = createAnthropicProvider({ apiKey: "sk-ant-test-key-test-key-test-key", fetch: fn, maxRetries: 0 });
    const tools = [{ name: "search", description: "Search records", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } }];
    const reply = await provider.generate("claude-sonnet-5-5", { ...input, tools });
    expect(reply.stopReason).toBe("tool_use");
    expect(reply.toolCalls).toEqual([{ id: "toolu_1", name: "search", input: { query: "recursion" } }]);
    expect(calls[0].body.tools).toEqual([{ name: "search", description: "Search records", input_schema: tools[0].inputSchema }]);

    const next = buildAnthropicParams("claude-sonnet-5-5", {
      ...input,
      tools,
      messages: [
        { role: "user", content: "hello" },
        { role: "assistant", content: { providerContent: reply.providerContent } },
        { role: "user", content: [{ type: "tool_result", toolUseId: "toolu_1", content: "<results/>" }, { type: "tool_result", toolUseId: "toolu_2", content: "bad", isError: true }] },
      ],
    });
    expect(next.messages[1]).toEqual({ role: "assistant", content: turn });
    expect(next.messages[2]).toEqual({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_1", content: "<results/>" },
        { type: "tool_result", tool_use_id: "toolu_2", content: "bad", is_error: true },
      ],
    });
  });

  it("asks for JSON matching a schema when one is given", () => {
    const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false };
    expect(buildAnthropicParams("claude-sonnet-5-5", { ...input, jsonSchema: schema }).output_config).toEqual({
      effort: "low",
      format: { type: "json_schema", schema },
    });
  });

  it("reports a declined request as a refusal", async () => {
    const { fn } = fakeFetch(200, message({ content: [], stop_reason: "refusal" }));
    const provider = createAnthropicProvider({ apiKey: "sk-ant-test-key-test-key-test-key", fetch: fn, maxRetries: 0 });
    expect((await provider.generate("claude-sonnet-5-5", input)).stopReason).toBe("refusal");
  });

  it("splits usage by model when a fallback model answered", async () => {
    const { fn } = fakeFetch(
      200,
      message({
        model: "claude-sonnet-5",
        usage: {
          input_tokens: 30, output_tokens: 8, cache_read_input_tokens: 0, cache_creation_input_tokens: 0,
          iterations: [
            { type: "message", model: "claude-sonnet-5-5", input_tokens: 15, output_tokens: 2, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
            { type: "fallback_message", model: "claude-sonnet-5", input_tokens: 15, output_tokens: 6, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
          ],
        },
      }),
    );
    const provider = createAnthropicProvider({ apiKey: "sk-ant-test-key-test-key-test-key", fetch: fn, maxRetries: 0 });
    const reply = await provider.generate("claude-sonnet-5-5", input);
    expect(reply.model).toBe("claude-sonnet-5");
    expect(reply.usage.map((u) => [u.model, u.outputTokens])).toEqual([["claude-sonnet-5-5", 2], ["claude-sonnet-5", 6]]);
  });

  it.each([
    [401, "auth"],
    [429, "rate_limited"],
    [400, "bad_request"],
    [529, "overloaded"],
  ])("turns HTTP %i into a %s error without leaking provider text", async (status, code) => {
    const { fn } = fakeFetch(status, { type: "error", error: { type: "x", message: "secret provider detail" } });
    const provider = createAnthropicProvider({ apiKey: "sk-ant-test-key-test-key-test-key", fetch: fn, maxRetries: 0 });
    const error = await provider.generate("claude-sonnet-5-5", input).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AIProviderError);
    expect((error as AIProviderError).code).toBe(code);
    expect((error as AIProviderError).message).not.toContain("secret provider detail");
  });
});
