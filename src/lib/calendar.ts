// Month-grid helpers for the calendar page. Pure functions on "YYYY-MM-DD"
// strings, so the grid is the same whatever the server's own time zone is.
// Tested in calendar.test.ts.

import { toDateTimeLocalValue, zonedDateTimeToUtc } from "./dates";

export type YearMonth = { year: number; month: number }; // month 1-12

const pad = (n: number) => String(n).padStart(2, "0");

export function formatYearMonth({ year, month }: YearMonth): string {
  return `${year}-${pad(month)}`;
}

/** "2026-12" -> {2026, 12}; anything else -> the month `now` falls in, in `timeZone`. */
export function parseYearMonth(value: string | undefined, now: Date, timeZone: string): YearMonth {
  const m = value ? /^(\d{4})-(\d{2})$/.exec(value) : null;
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (year >= 1970 && year <= 9999 && month >= 1 && month <= 12) return { year, month };
  }
  const local = toDateTimeLocalValue(now, timeZone);
  return { year: Number(local.slice(0, 4)), month: Number(local.slice(5, 7)) };
}

export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthLabel({ year, month }: YearMonth): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export type GridDay = { date: string; day: number; inMonth: boolean };

/** Weeks (Monday first) covering the whole month, padded with days from the months around it. */
export function monthGrid({ year, month }: YearMonth): GridDay[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7; // 0 = Monday
  const start = Date.UTC(year, month - 1, 1 - mondayOffset);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weekCount = Math.ceil((mondayOffset + daysInMonth) / 7);

  return Array.from({ length: weekCount }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(start + (w * 7 + d) * 86_400_000);
      return {
        date: date.toISOString().slice(0, 10),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month - 1,
      };
    }),
  );
}

/** The UTC instants where the month starts and the next one starts, in `timeZone`. */
export function monthRange(ym: YearMonth, timeZone: string): { from: Date; to: Date } {
  const next = addMonths(ym, 1);
  return {
    from: zonedDateTimeToUtc(`${formatYearMonth(ym)}-01T00:00`, timeZone)!,
    to: zonedDateTimeToUtc(`${formatYearMonth(next)}-01T00:00`, timeZone)!,
  };
}

const DAY_MS = 86_400_000;
const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Monday of the week containing "YYYY-MM-DD". */
export function startOfWeek(date: string): string {
  const ms = Date.parse(`${date}T00:00:00Z`);
  const mondayOffset = (new Date(ms).getUTCDay() + 6) % 7;
  return dayString(ms - mondayOffset * DAY_MS);
}

export function addDays(date: string, days: number): string {
  return dayString(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);
}

/** The seven "YYYY-MM-DD" days of the week starting on `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** "?week=2026-12-07" (any day works) -> that week's Monday; else this week's Monday in `timeZone`. */
export function parseWeek(value: string | undefined, now: Date, timeZone: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    const normalized = dayString(Date.parse(`${value}T00:00:00Z`));
    if (normalized === value) return startOfWeek(value);
  }
  return startOfWeek(toDateTimeLocalValue(now, timeZone).slice(0, 10));
}

/** UTC instants where the week starts and the next week starts, in `timeZone`. */
export function weekRange(monday: string, timeZone: string): { from: Date; to: Date } {
  return {
    from: zonedDateTimeToUtc(`${monday}T00:00`, timeZone)!,
    to: zonedDateTimeToUtc(`${addDays(monday, 7)}T00:00`, timeZone)!,
  };
}

/** "Dec 7 – 13, 2026" or "Dec 28, 2026 – Jan 3, 2027". */
export function weekLabel(monday: string): string {
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const sunday = addDays(monday, 6);
  if (monday.slice(0, 4) !== sunday.slice(0, 4)) {
    return `${fmt(monday, { month: "short", day: "numeric", year: "numeric" })} – ${fmt(sunday, { month: "short", day: "numeric", year: "numeric" })}`;
  }
  if (monday.slice(5, 7) !== sunday.slice(5, 7)) {
    return `${fmt(monday, { month: "short", day: "numeric" })} – ${fmt(sunday, { month: "short", day: "numeric" })}, ${sunday.slice(0, 4)}`;
  }
  return `${fmt(monday, { month: "short", day: "numeric" })} – ${Number(sunday.slice(8, 10))}, ${sunday.slice(0, 4)}`;
}
