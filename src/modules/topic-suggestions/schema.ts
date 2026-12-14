import * as z from "zod";
import { AI_BLOCK_MESSAGES, type AIBlockReason } from "@/modules/ai/schema";

// Topic and link suggestions (A4, ADR-045). Pure: replies the AI must give,
// how they are checked, and the messages the pages show.

export const MAX_TOPIC_SUGGESTIONS = 6;
export const MAX_TOPIC_MATCHES = 5;

// Structured output: the reply must be JSON in exactly these shapes.
export const TOPICS_JSON_SCHEMA = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, reason: { type: "string" }, source: { type: "string" }, quote: { type: "string" } },
        required: ["name", "reason", "source", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["topics"],
  additionalProperties: false,
} as const;

export const MATCHES_JSON_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: { topic: { type: "string" }, reason: { type: "string" }, quote: { type: "string" } },
        required: ["topic", "reason", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["matches"],
  additionalProperties: false,
} as const;

// ...and is checked again here: parsing isn't trust.
export const TopicsReplySchema = z.object({
  topics: z
    .array(z.object({ name: z.string().trim().max(200), reason: z.string().trim().max(1000), source: z.string().trim().max(20), quote: z.string().max(1000) }))
    .max(30),
});

export const MatchesReplySchema = z.object({
  matches: z.array(z.object({ topic: z.string().trim().max(20), reason: z.string().trim().max(1000), quote: z.string().max(1000) })).max(30),
});

/** A name worth proposing: 1–120 characters once trimmed and single-spaced. */
export function cleanTopicName(name: string): string | null {
  const n = name.replace(/\s+/g, " ").trim();
  return n.length >= 1 && n.length <= 120 ? n : null;
}

/** A reason short enough for one line on a card. */
export function cleanReason(reason: string): string {
  const r = reason.replace(/\s+/g, " ").trim();
  return r.length <= 300 ? r : `${r.slice(0, 297)}…`;
}

export type TopicSuggestFailure = AIBlockReason | "not-found" | "no-text" | "no-topics" | "unusable";

export type TopicSuggestResult =
  | { ok: true; proposed: number; autoRun: number; dropped: number }
  | { ok: false; reason: TopicSuggestFailure };

export function topicSuggestFailureMessage(reason: TopicSuggestFailure, what: "space" | "course" | "item"): string {
  if (reason in AI_BLOCK_MESSAGES) return AI_BLOCK_MESSAGES[reason as AIBlockReason];
  if (reason === "not-found") return what === "item" ? "That Library entry wasn't found." : `That ${what} wasn't found.`;
  if (reason === "no-text") {
    return what === "item"
      ? "This entry has no text CoursePilot can read (notes and read files only), so there is nothing to match."
      : `None of this ${what}'s Library entries has text CoursePilot can read yet. Link a note or an uploaded file first.`;
  }
  if (reason === "no-topics") return "You have no topics yet, or this entry is already linked to all of them. Add topics to a Learning Space or course first.";
  return "The AI's answer wasn't in the expected form, so nothing was suggested. Please try again.";
}

/** The message after a successful run. */
export function topicSuggestSuccessMessage(r: { proposed: number; autoRun: number; dropped: number }, kind: "topics" | "matches"): string {
  const waiting = r.proposed - r.autoRun;
  if (r.proposed === 0) {
    return kind === "topics"
      ? "No new topics to suggest: the AI found nothing in your material that isn't already in your outline (or what it found couldn't be backed by a quote)."
      : "No matching topics found for this entry (or what the AI found couldn't be backed by a quote).";
  }
  const parts: string[] = [];
  if (waiting > 0) parts.push(waiting === 1 ? "1 suggestion is waiting for you below." : `${waiting} suggestions are waiting for you below.`);
  if (r.autoRun > 0) parts.push(r.autoRun === 1 ? "1 link was added for you (Auto for low-risk); you can undo it below." : `${r.autoRun} links were added for you (Auto for low-risk); you can undo them below.`);
  if (r.dropped > 0) parts.push(r.dropped === 1 ? "1 was left out because its quote wasn't found in your text." : `${r.dropped} were left out because their quotes weren't found in your text.`);
  return parts.join(" ");
}

export const ScopeInputSchema = z.object({ kind: z.enum(["space", "course"]), id: z.string().trim().regex(/^[A-Za-z0-9]{1,64}$/) });
export const ResourceInputSchema = z.string().trim().regex(/^[A-Za-z0-9]{1,64}$/);
