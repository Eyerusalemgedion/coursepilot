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
