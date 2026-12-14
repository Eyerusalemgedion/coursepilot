import type { AIProvider, AIReply, AIRequestInput } from "./types";

// A provider that never touches the network (ADR-042). Tests give it a script
// of replies (or errors) and read back the requests it received. In
// development and end-to-end tests (AI_PROVIDER=scripted) it answers with a
// fixed, clearly labelled reply, and the UI says replies are scripted.

export type ScriptStep = Partial<AIReply> | Error | ((input: AIRequestInput) => Partial<AIReply> | Error);

export const SCRIPTED_MODEL_NOTE = "Scripted test reply: nothing was sent to an AI provider.";

export function createScriptedProvider(script: ScriptStep[] = []) {
  const queue = [...script];
  const received: { model: string; input: AIRequestInput }[] = [];
  const provider: AIProvider & { received: typeof received; remaining: () => number } = {
    name: "scripted",
    received,
    remaining: () => queue.length,
    async generate(model, input) {
      received.push({ model, input });
      const next = queue.shift();
      const step = typeof next === "function" ? next(input) : next;
      if (step instanceof Error) throw step;
      const text = step?.text ?? SCRIPTED_MODEL_NOTE;
      return {
        text,
        stopReason: step?.stopReason ?? "done",
        model: step?.model ?? model,
        // Rough token counts so usage and limits behave as with a real provider.
        usage: step?.usage ?? [
          {
            model,
            inputTokens: Math.ceil((input.system.length + input.messages.reduce((n, m) => n + m.content.length, 0)) / 4),
            outputTokens: Math.ceil(text.length / 4),
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
          },
        ],
      };
    },
  };
  return provider;
}
