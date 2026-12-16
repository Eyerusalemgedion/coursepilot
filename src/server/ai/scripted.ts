import { messageText, type AIProvider, type AIReply, type AIRequestInput } from "./types";

// A provider that never touches the network (ADR-042). Tests give it a script
// of replies (or errors) and read back the requests it received. In
// development and end-to-end tests (AI_PROVIDER=scripted) it answers with a
// fixed, clearly labelled reply, and the UI says replies are scripted.

export type ScriptStep = Partial<AIReply> | Error | ((input: AIRequestInput) => Partial<AIReply> | Error);

export const SCRIPTED_MODEL_NOTE = "Scripted test reply: nothing was sent to an AI provider.";

/**
 * The default reply when no script is given (development, end-to-end tests).
 * For a summary, topic or topic-match request it returns valid JSON whose quotes really are in the
 * material, so the whole path (structured reply, quote check, saving) runs;
 * the text says plainly that it is scripted.
 */
export function defaultScriptedText(input: AIRequestInput): string {
  const props = (input.jsonSchema?.properties ?? {}) as Record<string, unknown>;
  const last = input.messages.at(-1);
  const content = last ? messageText(last) : "";
  const sentencesOf = (material: string) =>
    material
      .split(/(?<=[.!?\u1362])\s+|\n+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 20 && t.length <= 200);
  // A4 "Suggest topics": one topic per material block, named after its first sentence, quoting it.
  if ("topics" in props) {
    const blocks = [...content.matchAll(/<material id="([^"]+)">\n(?:Title: [^\n]*\n\n)?([\s\S]*?)\n<\/material>/g)];
    const topics = blocks.slice(0, 3).flatMap(([, id, text]) => {
      const quote = sentencesOf(text)[0];
      return quote ? [{ name: `Scripted: ${quote.split(/\s+/).slice(0, 4).join(" ")}`, reason: SCRIPTED_MODEL_NOTE, source: id, quote }] : [];
    });
    return JSON.stringify({ topics });
  }
  // A4 "Find matching topics": the first topic in the list, quoting the first sentence.
  if ("matches" in props) {
    const key = /<topics>\n(t\d+):/.exec(content)?.[1];
    const material = /<material>\n(?:Title: [^\n]*\n\n)?([\s\S]*)\n<\/material>/.exec(content)?.[1] ?? "";
    const quote = sentencesOf(material)[0];
    return JSON.stringify({ matches: key && quote ? [{ topic: key, reason: SCRIPTED_MODEL_NOTE, quote }] : [] });
  }
  if ("keyPoints" in props) {
    const material = /<material>\n(?:Title: [^\n]*\n\n)?([\s\S]*)\n<\/material>/.exec(content)?.[1] ?? "";
    const sentences = sentencesOf(material).slice(0, 3);
    return JSON.stringify({
      summary: `${SCRIPTED_MODEL_NOTE} This stands in for an AI summary of the material.`,
      keyPoints: sentences.map((quote, i) => ({ point: `Scripted point ${i + 1}, taken from the text.`, quote })),
    });
  }
  return SCRIPTED_MODEL_NOTE;
}

/**
 * The default turn for a request with tools (A5 assistant): first search for
 * the question's longest word; once results are back, answer citing the first record
 * returned, or with no citation when nothing was found (which the assistant
 * turns into "I couldn't find this in your records").
 */
export function defaultScriptedToolTurn(input: AIRequestInput): Partial<AIReply> {
  const last = input.messages.at(-1);
  if (last?.role === "user" && Array.isArray(last.content)) {
    const ref = /<record ref="([A-Z]\d+)"/.exec(messageText(last))?.[1];
    return { text: ref ? `${SCRIPTED_MODEL_NOTE} The first matching record is this one [${ref}].` : `${SCRIPTED_MODEL_NOTE} Nothing matched.`, toolCalls: [] };
  }
  const question = /<question>\n([\s\S]*?)\n<\/question>/.exec(last ? messageText(last) : "")?.[1] ?? "";
  const query = question.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)[0] || question.slice(0, 50);
  const call = { id: "scripted_1", name: "search", input: { query } };
  return { text: "", stopReason: "tool_use", toolCalls: [call], providerContent: [{ type: "tool_use", ...call }] };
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
      const tooled = !step && input.tools?.length ? defaultScriptedToolTurn(input) : null;
      const text = step?.text ?? tooled?.text ?? defaultScriptedText(input);
      return {
        toolCalls: step?.toolCalls ?? tooled?.toolCalls,
        providerContent: step?.providerContent ?? tooled?.providerContent,
        text,
        stopReason: step?.stopReason ?? tooled?.stopReason ?? "done",
        model: step?.model ?? model,
        // Rough token counts so usage and limits behave as with a real provider.
        usage: step?.usage ?? [
          {
            model,
            inputTokens: Math.ceil((input.system.length + input.messages.reduce((n, m) => n + messageText(m).length, 0)) / 4),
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
