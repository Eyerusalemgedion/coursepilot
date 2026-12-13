import { parseDateOnly, toDateTimeLocalValue, zonedDateTimeToUtc } from "./dates";

// Learning Journal (Phase 4, H1). Shared by the server and the forms. Pure
// functions, tested in journal.test.ts.

export const ACTIVITY_TYPES = [
  ["STUDIED", "Studied", "Worked through material on my own."],
  ["WATCHED", "Watched", "A video, lecture recording or talk."],
  ["READ", "Read", "A book, article, notes or documentation."],
  ["ATTENDED", "Attended", "A class, lab, tutorial or event."],
  ["PRACTICED", "Practiced", "Exercises, problems or past papers."],
  ["CREATED", "Created", "Built or wrote something."],
  ["REVIEWED", "Reviewed", "Went over something I'd learned before."],
  ["QUESTIONED", "Questioned", "Asked or looked into a question."],
  ["ASSESSED", "Assessed", "A quiz, exam or graded task."],
] as const;

export type ActivityTypeName = (typeof ACTIVITY_TYPES)[number][0];
export const ACTIVITY_TYPE_VALUES = ACTIVITY_TYPES.map(([v]) => v) as unknown as readonly [ActivityTypeName, ...ActivityTypeName[]];
export const ACTIVITY_TYPE_LABELS = Object.fromEntries(ACTIVITY_TYPES.map(([v, l]) => [v, l])) as Record<ActivityTypeName, string>;

/** Longest entry that can be recorded: one whole day. */
export const MAX_DURATION_MINUTES = 1440;
export const REFLECTION_MAX = 4000;

/** Hour of day used for an entry with no time given (see `occurredAtFrom`). */
const DATE_ONLY_HOUR = "12:00";

/**
 * The instant an entry happened. With a time ("14:30"), that wall-clock time in
 * the student's zone. Without one, noon that day in their zone: noon stays on
 * the same calendar day even if the zone later changes by up to ±11 hours,
 * where midnight would slip to the day before.
 */
export function occurredAtFrom(date: string, time: string | null, timeZone: string): Date | null {
  if (!parseDateOnly(date)) return null;
  return zonedDateTimeToUtc(`${date}T${time ?? DATE_ONLY_HOUR}`, timeZone);
}

/** The "YYYY-MM-DD" and "HH:MM" an instant shows as in `timeZone`, for the edit form. */
export function dateAndTimeIn(instant: Date, timeZone: string) {
  const local = toDateTimeLocalValue(instant, timeZone);
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

/** "45 min", "1 h", "2 h 15 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "Sun, Dec 13, 2026" or "Sun, Dec 13, 2026, 2:30 PM" in the student's zone. */
export function formatOccurredAt(instant: Date, hasTime: boolean, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(hasTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone,
  }).format(instant);
}

/**
 * Groups entries (already newest first) by calendar day in the student's zone,
 * with a heading for each: "Today", "Yesterday", or the date.
 */
export function groupByDay<T extends { occurredAt: Date }>(items: T[], timeZone: string, now: Date) {
  const today = dateAndTimeIn(now, timeZone).date;
  const yesterday = dateAndTimeIn(new Date(now.getTime() - 86_400_000), timeZone).date;
  const groups: { day: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dateAndTimeIn(item.occurredAt, timeZone).date;
    let group = groups[groups.length - 1];
    if (!group || group.day !== day) {
      const label =
        day === today
          ? "Today"
          : day === yesterday
            ? "Yesterday"
            : new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
      group = { day, label, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}
