import type { AIProvider, AIReply, AIRequestInput } from "./types";

// A provider that never touches the network (ADR-042). Tests give it a script
// of replies (or errors) and read back the requests it received. In
// development and end-to-end tests (AI_PROVIDER=scripted) it answers with a
// fixed, clearly labelled reply, and the UI says replies are scripted.

export type ScriptStep = Partial<AIReply> | Error | ((input: AIRequestInput) => Partial<AIReply> | Error);

export const SCRIPTED_MODEL_NOTE = "Scripted test reply: nothing was sent to an AI provider.";

/**
 * The default reply when no script is given (development, end-to-end tests).
 * For a summary request it returns valid JSON whose quotes really are in the
 * material, so the whole path (structured reply, quote check, saving) runs;
 * the text says plainly that it is scripted.
 */
export function defaultScriptedText(input: AIRequestInput): string {
  const props = (input.jsonSchema?.properties ?? {}) as Record<string, unknown>;
  if ("keyPoints" in props) {
    const material = /<material>\n(?:Title: [^\n]*\n\n)?([\s\S]*)\n<\/material>/.exec(input.messages.at(-1)?.content ?? "")?.[1] ?? "";
    const sentences = material
      .split(/(?<=[.!?\u1362])\s+|\n+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 20 && t.length <= 200)
      .slice(0, 3);
    return JSON.stringify({
      summary: `${SCRIPTED_MODEL_NOTE} This stands in for an AI summary of the material.`,
      keyPoints: sentences.map((quote, i) => ({ point: `Scripted point ${i + 1}, taken from the text.`, quote })),
    });
  }
  return SCRIPTED_MODEL_NOTE;
}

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
      const text = step?.text ?? defaultScriptedText(input);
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
