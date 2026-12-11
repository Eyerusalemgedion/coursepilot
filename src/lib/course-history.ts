// Course registration history (ADR-029). Pure helpers: which history entries
// an edit produces, and how an entry reads. Tested in course-history.test.ts.

export type CourseStatusValue = "PLANNED" | "ACTIVE" | "COMPLETED" | "DROPPED";
export type CourseChangeKindValue = "ADDED" | "DROPPED" | "READDED" | "COMPLETED" | "STATUS_CHANGED" | "DETAILS_CHANGED";

/** The course fields whose changes are recorded, with display values (term by name). */
export type CourseSnapshot = {
  title: string;
  code: string | null;
  credits: string | null;
  term: string | null;
  status: CourseStatusValue;
};

export type ChangeDraft = {
  kind: CourseChangeKindValue;
  fromStatus?: CourseStatusValue;
  toStatus?: CourseStatusValue;
  details?: Record<string, [string | null, string | null]>;
};

const DETAIL_FIELDS = ["title", "code", "credits", "term"] as const;

/** What happened to the status, as a history kind. */
export function statusChangeKind(from: CourseStatusValue, to: CourseStatusValue): CourseChangeKindValue {
  if (to === "DROPPED") return "DROPPED";
  if (from === "DROPPED") return "READDED";
  if (to === "COMPLETED") return "COMPLETED";
  return "STATUS_CHANGED";
}

/** History entries for an edit: one for a status change, one listing changed details. Empty if nothing tracked changed. */
export function describeCourseEdit(before: CourseSnapshot, after: CourseSnapshot): ChangeDraft[] {
  const drafts: ChangeDraft[] = [];
  const details: NonNullable<ChangeDraft["details"]> = {};
  for (const field of DETAIL_FIELDS) {
    const a = before[field] ?? null;
    const b = after[field] ?? null;
    if ((a ?? "") !== (b ?? "")) details[field] = [a, b];
  }
  if (Object.keys(details).length > 0) drafts.push({ kind: "DETAILS_CHANGED", details });
  if (before.status !== after.status) {
    drafts.push({ kind: statusChangeKind(before.status, after.status), fromStatus: before.status, toStatus: after.status });
  }
  return drafts;
}

const STATUS_WORDS: Record<CourseStatusValue, string> = {
  PLANNED: "planned",
  ACTIVE: "active",
  COMPLETED: "completed",
  DROPPED: "dropped",
};
const FIELD_WORDS: Record<string, string> = { title: "Title", code: "Code", credits: "Credits", term: "Term" };

/** One plain sentence for a history entry, without its date. */
export function describeChange(change: {
  kind: CourseChangeKindValue;
  fromStatus: CourseStatusValue | null;
  toStatus: CourseStatusValue | null;
  details: unknown;
}): string {
  switch (change.kind) {
    case "ADDED":
      return "Added";
    case "DROPPED":
      return "Dropped";
    case "READDED":
      return "Added again after being dropped";
    case "COMPLETED":
      return "Marked completed";
    case "STATUS_CHANGED":
      return change.fromStatus && change.toStatus
        ? `Status changed from ${STATUS_WORDS[change.fromStatus]} to ${STATUS_WORDS[change.toStatus]}`
        : "Status changed";
    case "DETAILS_CHANGED": {
      const details = (change.details ?? {}) as Record<string, [string | null, string | null]>;
      const parts = Object.entries(details).map(([field, [from, to]]) => {
        const name = FIELD_WORDS[field] ?? field;
        if (!from) return `${name} set to ${to}`;
        if (!to) return `${name} removed (was ${from})`;
        return `${name} changed from ${from} to ${to}`;
      });
      return parts.length > 0 ? parts.join("; ") : "Details changed";
    }
  }
}
