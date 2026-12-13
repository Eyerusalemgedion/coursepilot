import { describe, expect, it } from "vitest";
import { activityFormSchema } from "./schema";

const now = new Date("2026-12-13T17:00:00Z"); // 20:00 in Addis Ababa
const schema = activityFormSchema("Africa/Addis_Ababa", now);
const base = {
  type: "STUDIED",
  title: "Recursion exercises",
  description: "",
  date: "2026-12-13",
  time: "",
  durationMinutes: "",
  courseId: "",
  learningSpaceId: "",
  learned: "",
  practiced: "",
  confusedBy: "",
  nextSteps: "",
  topicIds: [] as string[],
  resourceIds: [] as string[],
  understanding: {} as Record<string, string>,
};
const parse = (o: Partial<typeof base>) => schema.safeParse({ ...base, ...o });
const errorsOf = (o: Partial<typeof base>) => {
  const r = parse(o);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("journal entry form", () => {
  it("accepts a minimal entry and turns empty fields into nulls", () => {
    const r = parse({});
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data).toMatchObject({ type: "STUDIED", title: "Recursion exercises", hasTime: false, durationMinutes: null, courseId: null, learned: null });
    expect(r.data.occurredAt.toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });

  it("checks type, title, date, time and duration", () => {
    expect(errorsOf({ type: "SLEPT" })).toEqual(["type"]);
    expect(errorsOf({ title: "  " })).toEqual(["title"]);
    expect(errorsOf({ date: "" })).toEqual(["date"]);
    expect(errorsOf({ date: "2026-02-30" })).toEqual(["date"]);
    expect(errorsOf({ time: "25:00" })).toEqual(["time"]);
    expect(errorsOf({ durationMinutes: "0" })).toEqual(["durationMinutes"]);
    expect(errorsOf({ durationMinutes: "1441" })).toEqual(["durationMinutes"]);
    expect(errorsOf({ durationMinutes: "90" })).toEqual([]);
  });

  it("refuses dates after today in the student's zone", () => {
    expect(errorsOf({ date: "2026-12-14" })).toEqual(["date"]);
    // It's already the 14th in Tokyo at this moment.
    expect(activityFormSchema("Asia/Tokyo", now).safeParse({ ...base, date: "2026-12-14" }).success).toBe(true);
  });

  it("keeps a typed time and removes duplicate links", () => {
    const r = parse({ time: "08:15", topicIds: ["t1", "t1", "t2"], resourceIds: ["r1"] });
    expect(r.success && r.data.hasTime).toBe(true);
    expect(r.success && r.data.occurredAt.toISOString()).toBe("2026-12-13T05:15:00.000Z");
    expect(r.success && r.data.topicIds).toEqual(["t1", "t2"]);
  });

  it("only keeps understanding changes for linked topics, and only known levels", () => {
    const r = parse({ topicIds: ["t1"], understanding: { t1: "PRACTICED", t9: "DEMONSTRATED" } });
    expect(r.success && [...r.data.understanding]).toEqual([["t1", "PRACTICED"]]);
    expect(errorsOf({ topicIds: ["t1"], understanding: { t1: "EXPERT" } })).toEqual(["understanding.t1"]);
    expect(errorsOf({ topicIds: ["bad id!"] })).toEqual(["topicIds.0"]);
  });
});

describe("journal entry form errors", () => {
  it("reports every field problem at once", () => {
    const r = schema.safeParse({ ...base, title: "", date: "2099-01-01", time: "9am" });
    expect(r.success ? [] : r.error.issues.map((i) => i.path.join(".")).sort()).toEqual(["date", "time", "title"]);
  });
});
