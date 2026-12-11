import { describe, expect, it } from "vitest";
import { todayDateOnly } from "./dates";
import { currentByDates } from "./terms";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const term = (name: string, start: string, end: string) => ({ name, startDate: d(start), endDate: d(end) });

describe("currentByDates", () => {
  const terms = [term("Semester I", "2026-09-07", "2027-01-15"), term("Semester II", "2027-02-01", "2027-06-20")];

  it("returns the term containing today, including its first and last day", () => {
    expect(currentByDates(terms, d("2026-11-01")).map((t) => t.name)).toEqual(["Semester I"]);
    expect(currentByDates(terms, d("2026-09-07")).map((t) => t.name)).toEqual(["Semester I"]);
    expect(currentByDates(terms, d("2027-01-15")).map((t) => t.name)).toEqual(["Semester I"]);
  });

  it("returns nothing between terms rather than guessing", () => {
    expect(currentByDates(terms, d("2027-01-20"))).toEqual([]);
  });

  it("returns every overlapping term, e.g. a summer course next to a semester", () => {
    const overlap = [...terms, term("Summer", "2027-06-01", "2027-08-01")];
    expect(currentByDates(overlap, d("2027-06-10")).map((t) => t.name)).toEqual(["Semester II", "Summer"]);
  });
});

describe("todayDateOnly", () => {
  it("uses the student's time zone, not UTC", () => {
    // 22:30 UTC on 14 Jan is already 15 Jan in Addis Ababa (UTC+3).
    const now = new Date("2027-01-14T22:30:00Z");
    expect(todayDateOnly(now, "Africa/Addis_Ababa").toISOString()).toBe("2027-01-15T00:00:00.000Z");
    expect(todayDateOnly(now, "UTC").toISOString()).toBe("2027-01-14T00:00:00.000Z");
  });
});
