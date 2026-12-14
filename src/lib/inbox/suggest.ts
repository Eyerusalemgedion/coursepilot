// Rules that turn an announcement into suggested actions ("rules@1").
// A suggestion is only a proposal: the student checks and confirms it, and can
// change every field. Dates are only suggested when the text states a full
// date (with a year); a time is only filled in when exactly one is written.

import type { Category, ExtractedFact } from "./extract";

export const SUGGESTION_RULES = "rules@1";

/** The kinds the Inbox rules propose (AI kinds are in src/modules/suggestions/schema.ts). */
export const INBOX_KINDS = ["ADD_TASK", "ADD_ASSIGNMENT", "ADD_EXAM"] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];
const MAX_SUGGESTIONS = 3;

export type SuggestionKind = "ADD_TASK" | "ADD_ASSIGNMENT" | "ADD_EXAM";
export type SuggestionPayload = {
  title: string;
  /** "2026-12-15", always stated in the text. */
  date: string;
  dateEvidence: string;
  /** "23:59" if exactly one time is written in the text, else null. */
  time: string | null;
  timeEvidence: string | null;
  /** Set only when the announcement is linked to exactly one of the student's courses. */
  courseId: string | null;
};
export type Suggestion = { kind: SuggestionKind; payload: SuggestionPayload };

const KIND_BY_CATEGORY: Partial<Record<Category, SuggestionKind>> = {
  EXAMINATION: "ADD_EXAM",
  ASSIGNMENT: "ADD_ASSIGNMENT",
  DEADLINE: "ADD_ASSIGNMENT",
  EVENT: "ADD_TASK",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Times written in the text: "11:59 PM", "2pm", "14:30". */
export function extractTimes(text: string): { value: string; evidence: string }[] {
  const found: { value: string; evidence: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])(?:m|\.m\.)(?![a-z])/gi)) {
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === "p") h += 12;
    found.push({ value: `${pad(h)}:${m[2] ?? "00"}`, evidence: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  for (const m of text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)) {
    const start = m.index!;
    if (found.some((f) => start >= f.start && start < f.end)) continue;
    found.push({ value: `${pad(Number(m[1]))}:${m[2]}`, evidence: m[0], start, end: start + m[0].length });
  }
  return found.map(({ value, evidence }) => ({ value, evidence }));
}

export function suggestActions(input: {
  category: Category;
  title: string;
  text: string;
  facts: ExtractedFact[];
  linkedCourseIds: string[];
  /** The student's local date, "2026-12-11". Dates before it are not suggested. */
  today: string;
}): Suggestion[] {
  const kind = KIND_BY_CATEGORY[input.category];
  if (!kind) return [];
  const dates = input.facts.filter((f) => f.name === "DATE" && /^\d{4}-\d{2}-\d{2}$/.test(f.value) && f.value >= input.today);
  if (dates.length === 0) return [];

  const times = extractTimes(input.text);
  const distinct = [...new Set(times.map((t) => t.value))];
  const time = distinct.length === 1 ? times[0] : null;
  const courseId = input.linkedCourseIds.length === 1 ? input.linkedCourseIds[0] : null;

  return dates.slice(0, MAX_SUGGESTIONS).map((d) => ({
    kind,
    payload: {
      title: input.title.slice(0, 200),
      date: d.value,
      dateEvidence: d.evidence,
      time: time?.value ?? null,
      timeEvidence: time?.evidence ?? null,
      courseId,
    },
  }));
}
