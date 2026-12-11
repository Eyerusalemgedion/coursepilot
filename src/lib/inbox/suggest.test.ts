import { describe, expect, it } from "vitest";
import { extract } from "./extract";
import { extractTimes, suggestActions } from "./suggest";

const run = (text: string, linkedCourseIds: string[] = [], today = "2026-12-11") => {
  const e = extract(text);
  return suggestActions({ category: e.category, title: e.title, text, facts: e.facts, linkedCourseIds, today });
};

describe("extractTimes", () => {
  it("reads 12-hour and 24-hour times", () => {
    expect(extractTimes("by 11:59 PM, or 2pm, or 14:30, or 9 a.m.")).toEqual([
      { value: "23:59", evidence: "11:59 PM" },
      { value: "14:00", evidence: "2pm" },
      { value: "09:00", evidence: "9 a.m." },
      { value: "14:30", evidence: "14:30" },
    ]);
    expect(extractTimes("12 am and 12pm")).toEqual([
      { value: "00:00", evidence: "12 am" },
      { value: "12:00", evidence: "12pm" },
    ]);
  });

  it("doesn't read words like 'spam' or 'program' as times", () => {
    expect(extractTimes("3 programs and 2 spam filters")).toEqual([]);
  });
});

describe("suggestActions", () => {
  it("suggests an assignment with the stated date and time, on the one linked course", () => {
    expect(run("CS401 assignment 2\nSubmit by 15 December 2026, 11:59 PM.", ["c1"])).toEqual([
      {
        kind: "ADD_ASSIGNMENT",
        payload: { title: "CS401 assignment 2", date: "2026-12-15", dateEvidence: "15 December 2026", time: "23:59", timeEvidence: "11:59 PM", courseId: "c1" },
      },
    ]);
  });

  it("suggests an exam, leaving the time empty when none or several are written", () => {
    const [s] = run("Midterm exam on 2027-01-10, rooms open 8:00, start 8:30");
    expect(s).toMatchObject({ kind: "ADD_EXAM", payload: { date: "2027-01-10", time: null, courseId: null } });
  });

  it("leaves the course empty when several courses are linked", () => {
    expect(run("Assignment due 20 December 2026", ["c1", "c2"])[0].payload.courseId).toBeNull();
  });

  it("suggests nothing without a full future date, or for categories that aren't actions", () => {
    expect(run("Assignment due 15th Dec")).toEqual([]);
    expect(run("Assignment was due 1 December 2026")).toEqual([]);
    expect(run("Library closes 20 December 2026")).toEqual([]);
  });

  it("suggests a to-do for an event", () => {
    expect(run("Career fair on 14 January 2027 at 10am")[0]).toMatchObject({ kind: "ADD_TASK", payload: { time: "10:00" } });
  });
});
