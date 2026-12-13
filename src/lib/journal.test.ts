import { describe, expect, it } from "vitest";
import { dateAndTimeIn, formatDuration, formatOccurredAt, groupByDay, occurredAtFrom } from "./journal";

describe("journal dates", () => {
  it("stores a date-only entry at noon in the student's zone, so it stays on that day", () => {
    const at = occurredAtFrom("2026-12-13", null, "Africa/Addis_Ababa")!;
    expect(at.toISOString()).toBe("2026-12-13T09:00:00.000Z");
    // Still the 13th if the student later moves 8 hours west or 6 hours east.
    expect(dateAndTimeIn(at, "America/New_York").date).toBe("2026-12-13");
    expect(dateAndTimeIn(at, "Asia/Tokyo").date).toBe("2026-12-13");
    expect(dateAndTimeIn(at, "Africa/Addis_Ababa")).toEqual({ date: "2026-12-13", time: "12:00" });
  });

  it("keeps a given time as wall-clock time in the zone", () => {
    const at = occurredAtFrom("2026-12-13", "08:15", "Africa/Addis_Ababa")!;
    expect(at.toISOString()).toBe("2026-12-13T05:15:00.000Z");
    expect(formatOccurredAt(at, true, "Africa/Addis_Ababa")).toBe("Sun, Dec 13, 2026, 8:15 AM");
    expect(formatOccurredAt(at, false, "Africa/Addis_Ababa")).toBe("Sun, Dec 13, 2026");
  });

  it("rejects impossible dates", () => {
    expect(occurredAtFrom("2026-02-31", null, "UTC")).toBeNull();
    expect(occurredAtFrom("13/12/2026", null, "UTC")).toBeNull();
  });

  it("formats durations", () => {
    expect([formatDuration(45), formatDuration(60), formatDuration(135)]).toEqual(["45 min", "1 h", "2 h 15 min"]);
  });
});

describe("groupByDay", () => {
  it("groups by the student's calendar day, with Today and Yesterday", () => {
    const tz = "Africa/Addis_Ababa";
    const now = new Date("2026-12-13T17:00:00Z");
    const at = (iso: string, title: string) => ({ occurredAt: new Date(iso), title });
    const groups = groupByDay(
      [
        at("2026-12-13T09:00:00Z", "a"),
        at("2026-12-12T22:30:00Z", "b"), // 01:30 on the 13th in Addis Ababa
        at("2026-12-12T09:00:00Z", "c"),
        at("2026-12-08T09:00:00Z", "d"),
      ],
      tz,
      now,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.title)])).toEqual([
      ["Today", ["a", "b"]],
      ["Yesterday", ["c"]],
      ["Tuesday, December 8, 2026", ["d"]],
    ]);
  });
});
