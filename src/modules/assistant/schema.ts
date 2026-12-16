import * as z from "zod";
import { AI_BLOCK_MESSAGES, type AIBlockReason } from "@/modules/ai/schema";

// "Ask my history" (A5, ADR-046). Pure: inputs, how an answer's citations are
// checked, and the messages the page shows.

export const MAX_QUESTION_CHARS = 1000;
export const NOT_FOUND_ANSWER = "I couldn't find this in your records.";

export type RecordType = "entry" | "resource" | "topic";
/** A record a tool returned in this answer, under the short ref the model saw (J1, L1, T1 …). */
export type IssuedRef = { type: RecordType; id: string; title: string };
export type Citation = IssuedRef & { n: number };

export const REF_PREFIX: Record<RecordType, string> = { entry: "J", resource: "L", topic: "T" };
export const RECORD_LABELS: Record<RecordType, string> = { entry: "Journal entry", resource: "Library entry", topic: "Topic" };

export function recordHref(c: { type: RecordType; id: string }): string {
  if (c.type === "entry") return `/journal/${c.id}`;
  if (c.type === "resource") return `/library/${c.id}`;
  return `/journal/topics/${c.id}`;
}

const REF_GROUP = /\[\s*([JLT]\d{1,3}(?:\s*[,;]\s*[JLT]\d{1,3})*)\s*\]/g;

/**
 * Keeps only citations to records the tools returned for this student in this
 * answer: [J2] becomes [1], an unknown or invented ref is removed. An answer
 * left with no citation isn't shown; the student gets NOT_FOUND_ANSWER instead,
 * so every answer shown rests on their own records.
 */
export function applyCitations(text: string, issued: ReadonlyMap<string, IssuedRef>): { content: string; citations: Citation[]; status: "ANSWERED" | "NOT_FOUND" } {
  const numbers = new Map<string, number>();
  const citations: Citation[] = [];
  const content = text
    .replace(REF_GROUP, (_all, group: string) => {
      const refs = group.split(/\s*[,;]\s*/);
      const out: string[] = [];
      for (const ref of refs) {
        const rec = issued.get(ref);
        if (!rec) continue;
        let n = numbers.get(ref);
        if (n === undefined) {
          n = citations.length + 1;
          numbers.set(ref, n);
          citations.push({ ...rec, n });
        }
        if (!out.includes(`[${n}]`)) out.push(`[${n}]`);
      }
      return out.join("");
    })
    // Tidy what removed refs leave behind ("word ." -> "word.").
    .replace(/[ \t]+([.,;:!?)፡-፨])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  if (citations.length === 0) return { content: NOT_FOUND_ANSWER, citations: [], status: "NOT_FOUND" };
  return { content, citations, status: "ANSWERED" };
}

/** An earlier answer as plain text for the model's context: its [n] markers mean nothing in a new question. */
export function historyText(content: string): string {
  return content.replace(/\[\d{1,3}\]/g, "").replace(/[ \t]+([.,;:!?])/g, "$1").trim();
}

/** Splits an answer into text and [n] markers, for rendering the markers as links. */
export function splitCitations(content: string): ({ text: string } | { n: number })[] {
  const parts: ({ text: string } | { n: number })[] = [];
  let last = 0;
  for (const m of content.matchAll(/\[(\d{1,3})\]/g)) {
    if (m.index > last) parts.push({ text: content.slice(last, m.index) });
    parts.push({ n: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < content.length) parts.push({ text: content.slice(last) });
  return parts;
}

export const CitationsSchema = z
  .array(z.object({ n: z.number().int().positive(), type: z.enum(["entry", "resource", "topic"]), id: z.string(), title: z.string() }))
  .catch([]);

export const AskSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, { error: "Type a question first." })
    .max(MAX_QUESTION_CHARS, { error: `Keep the question under ${MAX_QUESTION_CHARS} characters.` }),
  conversationId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{0,64}$/)
    .transform((v) => (v === "" ? null : v)),
});

export const ConversationIdSchema = z.string().trim().regex(/^[A-Za-z0-9]{1,64}$/);

export type AskFailure = AIBlockReason | "not-found" | "too_many_steps";

export function askFailureMessage(reason: AskFailure): string {
  if (reason in AI_BLOCK_MESSAGES) return AI_BLOCK_MESSAGES[reason as AIBlockReason];
  if (reason === "not-found") return "That conversation wasn't found.";
  return "The assistant needed too many searches for this question. Try asking something narrower.";
}
