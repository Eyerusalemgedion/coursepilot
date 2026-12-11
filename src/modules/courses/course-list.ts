// Types shared by the "Paste your course list" action and its form (O7).
import type { DraftCourse } from "@/lib/course-list";

export type ReviewRow = {
  include: boolean;
  code: string;
  title: string;
  credits: string;
  source: string;
  line: number;
  /** Title of an existing course with the same code, if any. */
  duplicateOf: string | null;
};

export type CourseListState =
  | undefined
  | { phase: "input"; text: string; error?: string }
  | {
      phase: "review";
      text: string;
      termId: string;
      rows: ReviewRow[];
      unrecognised: { line: number; text: string }[];
      truncated: boolean;
      error?: string;
      /** Errors per row index and field. */
      rowErrors?: Record<number, Partial<Record<"title" | "code" | "credits", string[]>>>;
    };

export const toReviewRow = (d: DraftCourse, existing: Map<string, string>): ReviewRow => {
  const duplicateOf = d.code ? (existing.get(d.code) ?? null) : null;
  return { include: duplicateOf === null, code: d.code ?? "", title: d.title, credits: d.credits ?? "", source: d.source, line: d.line, duplicateOf };
};
