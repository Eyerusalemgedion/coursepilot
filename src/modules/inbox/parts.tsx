import { CircleCheck, CircleHelp, CircleMinus } from "lucide-react";
import type { Reason } from "@/lib/inbox/match";
import type { Relevance } from "./schema";

// Small server-rendered pieces shared by the inbox list and detail pages.

export const RELEVANCE_LABELS: Record<Relevance, string> = {
  RELEVANT: "For you",
  NOT_RELEVANT: "Not for you",
  NEEDS_REVIEW: "Needs review",
};

const REASON_ICON = { match: CircleCheck, mismatch: CircleMinus, unknown: CircleHelp } as const;
const REASON_TONE = { match: "text-success", mismatch: "text-muted-foreground", unknown: "text-muted-foreground" } as const;
const REASON_SR = { match: "Matches:", mismatch: "Doesn't match:", unknown: "Unsure:" } as const;

/** Why CoursePilot sorted it where it did. Icons have text equivalents for screen readers. */
export function ReasonList({ reasons }: { reasons: Reason[] }) {
  if (reasons.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {reasons.map((r, i) => {
        const Icon = REASON_ICON[r.kind];
        return (
          <li key={i} className="flex items-start gap-2">
            <Icon className={`mt-0.5 size-4 shrink-0 ${REASON_TONE[r.kind]}`} />
            <span>
              <span className="sr-only">{REASON_SR[r.kind]} </span>
              {r.text}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function sourceText(message: { sourceLabel: string | null; kind: string } | undefined) {
  if (!message) return "Unknown source";
  return message.sourceLabel ?? "Added by you";
}

/** What the student changed that made CoursePilot sort an announcement again. */
export const TRIGGER_LABELS = {
  COURSES_CHANGED: "your courses changed",
  STUDIES_CHANGED: "your studies changed",
  TERMS_CHANGED: "your terms changed",
  FILE_READ: "CoursePilot read the attached file",
} as const;

/** "Moved from Needs review to Not for you". */
export function moveText(from: Relevance, to: Relevance) {
  return `Moved from ${RELEVANCE_LABELS[from]} to ${RELEVANCE_LABELS[to]}`;
}
