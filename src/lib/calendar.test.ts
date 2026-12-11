import { describe, expect, it } from "vitest";
import { addMonths, monthGrid, monthLabel, monthRange, parseWeek, parseYearMonth, startOfWeek, weekDays, weekLabel, weekRange } from "./calendar";

describe("calendar helpers", () => {
  it("parses ?month= and falls back to the current month in the user's time zone", () => {
    const now = new Date("2026-12-31T22:30:00Z"); // already Jan 1 in Addis Ababa (UTC+3)
    expect(parseYearMonth("2027-03", now, "UTC")).toEqual({ year: 2027, month: 3 });
    expect(parseYearMonth("2027-13", now, "UTC")).toEqual({ year: 2026, month: 12 });
    expect(parseYearMonth(undefined, now, "Africa/Addis_Ababa")).toEqual({ year: 2027, month: 1 });
  });

  it("adds months across year boundaries", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthLabel({ year: 2026, month: 12 })).toBe("December 2026");
  });

  it("builds Monday-first weeks that cover the month", () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const weeks = monthGrid({ year: 2026, month: 12 });
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toEqual({ date: "2026-11-30", day: 30, inMonth: false });
    expect(weeks[0][1]).toEqual({ date: "2026-12-01", day: 1, inMonth: true });
    expect(weeks[4][6]).toEqual({ date: "2027-01-03", day: 3, inMonth: false });
    // February 2027 starts on a Monday: exactly 4 weeks.
    expect(monthGrid({ year: 2027, month: 2 })).toHaveLength(4);
  });

  it("gives the month's range as UTC instants for the user's time zone", () => {
    const { from, to } = monthRange({ year: 2026, month: 12 }, "Africa/Addis_Ababa");
    expect(from.toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-31T21:00:00.000Z");
  });
});

describe("week helpers", () => {
  it("finds the Monday of a week and lists its days", () => {
    expect(startOfWeek("2026-12-11")).toBe("2026-12-07"); // Friday -> Monday
    expect(startOfWeek("2026-12-07")).toBe("2026-12-07");
    expect(startOfWeek("2026-12-13")).toBe("2026-12-07"); // Sunday belongs to the week before
    expect(weekDays("2026-12-28")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });

  it("parses ?week= and falls back to this week in the user's time zone", () => {
    const now = new Date("2026-12-13T22:30:00Z"); // Monday Dec 14 in Addis Ababa
    expect(parseWeek("2026-12-10", now, "UTC")).toBe("2026-12-07");
    expect(parseWeek("2026-02-31", now, "UTC")).toBe("2026-12-07");
    expect(parseWeek(undefined, now, "Africa/Addis_Ababa")).toBe("2026-12-14");
  });

  it("labels and ranges weeks", () => {
    expect(weekLabel("2026-12-07")).toBe("Dec 7 – 13, 2026");
    expect(weekLabel("2026-11-30")).toBe("Nov 30 – Dec 6, 2026");
    expect(weekLabel("2026-12-28")).toBe("Dec 28, 2026 – Jan 3, 2027");
    const { from, to } = weekRange("2026-12-07", "Africa/Addis_Ababa");
    expect(from.toISOString()).toBe("2026-12-06T21:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-13T21:00:00.000Z");
  });
});
