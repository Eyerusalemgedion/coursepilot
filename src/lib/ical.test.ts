import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseICalendar, parseStart } from "./ical";

const moodle = readFileSync(path.resolve(__dirname, "../../tests/fixtures/moodle-calendar.ics"), "utf8");

describe("parseICalendar", () => {
  it("reads a Moodle calendar export", () => {
    const events = parseICalendar(moodle, "Africa/Addis_Ababa");
    expect(events).toHaveLength(4);
    expect(events[0]).toEqual({
      uid: "1201@moodle.example.edu",
      summary: "Lab report 3 is due",
      // Folded lines are joined and \, and \n unescaped.
      description: "Submit your lab report as a single PDF, named with your student ID.\nLate work loses 10%.",
      categories: ["CS401"],
      url: null,
      start: { allDay: false, at: new Date("2026-12-15T20:59:00Z") },
    });
    // Properties inside a VALARM don't overwrite the event's own.
    expect(events[1]).toMatchObject({ summary: "Quiz 2 closes", description: "", categories: ["CS402"] });
    expect(events[3].start).toEqual({ allDay: true, date: "2027-01-15" });
  });

  it("refuses something that isn't a calendar", () => {
    expect(() => parseICalendar("<html>Log in to Moodle</html>", "UTC")).toThrow("not-a-calendar");
  });

  it("skips events without a UID or a readable start", () => {
    const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:No uid", "DTSTART:20270101T100000Z", "END:VEVENT", "BEGIN:VEVENT", "UID:x", "DTSTART:2027-01-01", "END:VEVENT", "END:VCALENDAR"].join("\n");
    expect(parseICalendar(ics, "UTC")).toEqual([]);
  });
});

describe("parseStart", () => {
  const prop = (value: string, params: Record<string, string> = {}) => ({ name: "DTSTART", params, value });

  it("reads TZID times in that zone, and floating times in the student's zone", () => {
    expect(parseStart(prop("20261215T235900", { TZID: "Africa/Addis_Ababa" }), "UTC")).toEqual({ allDay: false, at: new Date("2026-12-15T20:59:00Z") });
    expect(parseStart(prop("20261215T235900"), "Africa/Addis_Ababa")).toEqual({ allDay: false, at: new Date("2026-12-15T20:59:00Z") });
    expect(parseStart(prop("20261215T235900", { TZID: "Not/AZone" }), "UTC")).toEqual({ allDay: false, at: new Date("2026-12-15T23:59:00Z") });
  });

  it("rejects impossible dates", () => {
    expect(parseStart(prop("20260231"), "UTC")).toBeNull();
    expect(parseStart(prop("20260231T100000Z"), "UTC")).toBeNull();
  });
});
