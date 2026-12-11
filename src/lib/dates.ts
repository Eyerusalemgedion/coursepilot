// Date helpers for the Academic Hub. Two kinds of dates exist:
// - Calendar dates (term start/end): stored as a DATE at UTC midnight, so
//   "1 September" is the same day for everyone.
// - Instants (assignment due times): stored in UTC; the user types and reads
//   them in their profile time zone.
// Pure functions, tested in dates.test.ts.

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** "2026-09-01" -> Date at 2026-09-01T00:00:00Z, or null if not a real date. */
export function parseDateOnly(value: string): Date | null {
  const m = DATE_ONLY.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  // Rejects things like 2026-02-31, which Date would roll into March.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

/** Date at UTC midnight -> "2026-09-01" (for <input type="date">). */
export function toDateOnlyValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (e.g. +180 for Addis Ababa). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/**
 * "2026-09-01T23:59" typed by a user in `timeZone` -> the real UTC instant.
 * Returns null for malformed input. Around daylight-saving changes it picks
 * the offset in force at that wall-clock time (checked twice to settle).
 */
export function zonedDateTimeToUtc(value: string, timeZone: string): Date | null {
  const m = DATE_TIME_LOCAL.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (h > 23 || mi > 59 || !parseDateOnly(value.slice(0, 10))) return null;
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wallAsUtc - offsetMinutes(new Date(wallAsUtc), timeZone) * 60_000;
  guess = wallAsUtc - offsetMinutes(new Date(guess), timeZone) * 60_000;
  return new Date(guess);
}

/** UTC instant -> "2026-09-01T23:59" in `timeZone` (for <input type="datetime-local">). */
export function toDateTimeLocalValue(instant: Date, timeZone: string): string {
  const local = new Date(instant.getTime() + offsetMinutes(instant, timeZone) * 60_000);
  return local.toISOString().slice(0, 16);
}

/** "Tue, Sep 1, 2026" for a calendar date. */
export function formatDateOnly(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** "Tue, Sep 1, 11:59 PM" for an instant, in the user's time zone. */
export function formatDateTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(instant);
}

/** Whole calendar days from `now` to `due`, counted in `timeZone` (0 = today, -1 = yesterday). */
export function daysUntil(due: Date, now: Date, timeZone: string): number {
  const day = (d: Date) => Date.parse(toDateTimeLocalValue(d, timeZone).slice(0, 10));
  return Math.round((day(due) - day(now)) / 86_400_000);
}

/** "Overdue by 2 days", "Due today", "Due tomorrow", "Due in 5 days". */
export function describeDue(due: Date, now: Date, timeZone: string): string {
  const days = daysUntil(due, now, timeZone);
  if (due.getTime() < now.getTime()) {
    if (days === 0) return "Overdue (today)";
    return `Overdue by ${-days} day${days === -1 ? "" : "s"}`;
  }
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

/** "Today", "Tomorrow", "In 5 days", "3 days ago": for scheduled events like exams. */
export function describeWhen(at: Date, now: Date, timeZone: string): string {
  const days = daysUntil(at, now, timeZone);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 1 ? `In ${days} days` : `${-days} days ago`;
}

/**
 * "15 December 2026, 23:59" (or "15 December 2026" without a time) in
 * `timeZone`. Connectors write dates this way into inbox text because the
 * inbox rules read it as a stated date and time.
 */
export function formatStatedDate(instant: Date, timeZone: string, withTime = true): string {
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone }).format(instant);
  if (!withTime) return date;
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(instant);
  return `${date}, ${time}`;
}

/** The calendar date it is now in `timeZone`, as a Date at UTC midnight (comparable with DATE columns). */
export function todayDateOnly(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}
