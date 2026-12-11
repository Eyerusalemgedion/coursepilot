import { describe, expect, it } from "vitest";
import {
  daysUntil,
  describeDue,
  describeWhen,
  formatDateOnly,
  parseDateOnly,
  toDateOnlyValue,
  toDateTimeLocalValue,
  zonedDateTimeToUtc,
} from "./dates";

describe("calendar dates", () => {
  it("parses YYYY-MM-DD to UTC midnight and back", () => {
    const date = parseDateOnly("2026-09-01");
    expect(date?.toISOString()).toBe("2026-09-01T00:00:00.000Z");
    expect(toDateOnlyValue(date!)).toBe("2026-09-01");
    expect(formatDateOnly(date!)).toBe("Tue, Sep 1, 2026");
  });

  it("rejects impossible or malformed dates", () => {
    expect(parseDateOnly("2026-02-31")).toBeNull();
    expect(parseDateOnly("2026-13-01")).toBeNull();
    expect(parseDateOnly("01/09/2026")).toBeNull();
    expect(parseDateOnly("")).toBeNull();
  });
});

describe("instants in the user's time zone", () => {
  it("converts local wall time to UTC (no DST zone)", () => {
    // Addis Ababa is UTC+3 all year.
    expect(zonedDateTimeToUtc("2026-09-01T23:59", "Africa/Addis_Ababa")?.toISOString()).toBe("2026-09-01T20:59:00.000Z");
  });

  it("handles daylight saving time", () => {
    // New York: UTC-4 in summer, UTC-5 in winter.
    expect(zonedDateTimeToUtc("2026-07-01T09:00", "America/New_York")?.toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedDateTimeToUtc("2026-12-01T09:00", "America/New_York")?.toISOString()).toBe("2026-12-01T14:00:00.000Z");
  });

  it("round-trips for edit forms", () => {
    const instant = new Date("2026-09-01T20:59:00Z");
    expect(toDateTimeLocalValue(instant, "Africa/Addis_Ababa")).toBe("2026-09-01T23:59");
    expect(toDateTimeLocalValue(instant, "UTC")).toBe("2026-09-01T20:59");
  });

  it("rejects malformed input", () => {
    expect(zonedDateTimeToUtc("2026-09-01", "UTC")).toBeNull();
    expect(zonedDateTimeToUtc("2026-09-31T10:00", "UTC")).toBeNull();
    expect(zonedDateTimeToUtc("2026-09-01T25:00", "UTC")).toBeNull();
  });
});

describe("due labels", () => {
  const tz = "Africa/Addis_Ababa";
  const now = new Date("2026-09-01T09:00:00Z"); // 12:00 local

  it("counts calendar days in the user's time zone", () => {
    // 22:30 UTC on Sep 1 is already Sep 2 in Addis Ababa.
    expect(daysUntil(new Date("2026-09-01T22:30:00Z"), now, tz)).toBe(1);
  });

  it("describes upcoming and overdue deadlines", () => {
    expect(describeDue(new Date("2026-09-01T18:00:00Z"), now, tz)).toBe("Due today");
    expect(describeDue(new Date("2026-09-02T18:00:00Z"), now, tz)).toBe("Due tomorrow");
    expect(describeDue(new Date("2026-09-06T18:00:00Z"), now, tz)).toBe("Due in 5 days");
    expect(describeDue(new Date("2026-09-01T06:00:00Z"), now, tz)).toBe("Overdue (today)");
    expect(describeDue(new Date("2026-08-31T06:00:00Z"), now, tz)).toBe("Overdue by 1 day");
    expect(describeDue(new Date("2026-08-28T06:00:00Z"), now, tz)).toBe("Overdue by 4 days");
  });
});

describe("event labels", () => {
  it("describes scheduled events relative to today", () => {
    const tz = "UTC";
    const now = new Date("2026-09-01T09:00:00Z");
    expect(describeWhen(new Date("2026-09-01T18:00:00Z"), now, tz)).toBe("Today");
    expect(describeWhen(new Date("2026-09-02T08:00:00Z"), now, tz)).toBe("Tomorrow");
    expect(describeWhen(new Date("2026-09-08T08:00:00Z"), now, tz)).toBe("In 7 days");
    expect(describeWhen(new Date("2026-08-31T08:00:00Z"), now, tz)).toBe("Yesterday");
    expect(describeWhen(new Date("2026-08-29T08:00:00Z"), now, tz)).toBe("3 days ago");
  });
});
