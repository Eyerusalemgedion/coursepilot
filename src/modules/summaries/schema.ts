import * as z from "zod";
import type { AIBlockReason } from "@/modules/ai/schema";
import { AI_BLOCK_MESSAGES } from "@/modules/ai/schema";
import { MAX_TEXT_CHARS } from "@/lib/text-limits";

// What can be summarized, and the reply the AI must give (A2, ADR-043).
// Pure: used by the service and by the Library page for its messages.

/** Fewer characters than this isn't worth a request. */
export const MIN_SUMMARY_SOURCE_CHARS = 200;
export const MAX_KEY_POINTS = 6;

type SourceFields = {
  type: string;
  title: string;
  description: string | null;
  textStatus: string | null;
  extractedText: string | null;
  isImage: boolean;
};

export type SummarySource =
  | { ok: true; text: string; partial: boolean; kind: "note" | "file" }
  | { ok: false; why: SummaryUnavailable };

export type SummaryUnavailable = "not-readable-type" | "image" | "scan" | "reading" | "read-failed" | "empty" | "too-short";

/** The text an AI summary would be made from, or why there is none. Never fetches anything. */
export function summarySource(r: SourceFields): SummarySource {
  if (r.type === "NOTE") {
    const text = (r.description ?? "").trim();
    if (text === "") return { ok: false, why: "empty" };
    if (text.length < MIN_SUMMARY_SOURCE_CHARS) return { ok: false, why: "too-short" };
    return { ok: true, text, partial: false, kind: "note" };
  }
  if (r.type !== "FILE") return { ok: false, why: "not-readable-type" };
  if (r.isImage || r.textStatus === "NOT_READ") return { ok: false, why: "image" };
  if (r.textStatus === "NO_TEXT") return { ok: false, why: "scan" };
  if (r.textStatus === "READING") return { ok: false, why: "reading" };
  if (r.textStatus === "FAILED") return { ok: false, why: "read-failed" };
  const text = (r.extractedText ?? "").trim();
  if (text === "") return { ok: false, why: "empty" };
  if (text.length < MIN_SUMMARY_SOURCE_CHARS) return { ok: false, why: "too-short" };
  // Files are read up to MAX_TEXT_CHARS (then trimmed), so text this long was cut.
  return { ok: true, text, partial: text.length >= MAX_TEXT_CHARS - 100, kind: "file" };
}

export const UNAVAILABLE_MESSAGES: Record<SummaryUnavailable, string> = {
  "not-readable-type": "CoursePilot doesn't open web pages, videos or books, so it has no text to summarize here. Notes and uploaded files can be summarized.",
  image: "CoursePilot can't read the text in images yet, so there is nothing to summarize.",
  scan: "This file has no text layer (for example a scanned PDF), so there is nothing to summarize.",
  reading: "CoursePilot is still reading this file. You can summarize it once the text is ready.",
  "read-failed": "Reading this file's text failed. Try reading it again first.",
  empty: "There is no text to summarize yet.",
  "too-short": `This text is too short to need a summary (under ${MIN_SUMMARY_SOURCE_CHARS} characters).`,
};

// The reply must be JSON in this shape (structured output), and is checked
// again here: the model's output is never trusted just because it parsed.
export const SUMMARY_JSON_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    keyPoints: {
      type: "array",
      items: {
        type: "object",
        properties: { point: { type: "string" }, quote: { type: "string" } },
        required: ["point", "quote"],
        additionalProperties: false,
      },
    },
  },
  required: ["summary", "keyPoints"],
  additionalProperties: false,
} as const;

export const SummaryReplySchema = z.object({
  summary: z.string().trim().min(1).max(2000),
  keyPoints: z
    .array(z.object({ point: z.string().trim().max(500), quote: z.string().max(1000) }))
    .max(20)
    .transform((points) => points.slice(0, MAX_KEY_POINTS)),
});

export type SummarizeFailure = AIBlockReason | SummaryUnavailable | "not-found" | "unusable" | "unchecked";

export function summarizeFailureMessage(reason: SummarizeFailure): string {
  if (reason in AI_BLOCK_MESSAGES) return AI_BLOCK_MESSAGES[reason as AIBlockReason];
  if (reason in UNAVAILABLE_MESSAGES) return UNAVAILABLE_MESSAGES[reason as SummaryUnavailable];
  if (reason === "not-found") return "That Library entry wasn't found.";
  if (reason === "unusable") return "The AI's answer wasn't in the expected form, so it wasn't saved. Please try again.";
  return "None of the AI's points could be matched to a quote from your text, so the summary wasn't saved. Please try again.";
}

export const ResourceIdSchema = z.string().trim().min(1).max(100);
