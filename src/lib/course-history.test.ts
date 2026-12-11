import { describe, expect, it } from "vitest";
import { describeChange, describeCourseEdit, statusChangeKind, type CourseSnapshot } from "./course-history";

const base: CourseSnapshot = { title: "Data Structures", code: "CS201", credits: "3", term: "Semester I", status: "ACTIVE" };

describe("describeCourseEdit", () => {
  it("records nothing when no tracked field changed", () => {
    expect(describeCourseEdit(base, { ...base })).toEqual([]);
  });

  it("treats an empty value and a missing value as the same", () => {
    expect(describeCourseEdit({ ...base, code: null }, { ...base, code: "" as unknown as null })).toEqual([]);
  });

  it("lists changed details with old and new values", () => {
    expect(describeCourseEdit(base, { ...base, code: "CS2011", term: null })).toEqual([
      { kind: "DETAILS_CHANGED", details: { code: ["CS201", "CS2011"], term: ["Semester I", null] } },
    ]);
  });

  it("records a status change as its own entry", () => {
    expect(describeCourseEdit(base, { ...base, status: "DROPPED" })).toEqual([
      { kind: "DROPPED", fromStatus: "ACTIVE", toStatus: "DROPPED" },
    ]);
  });
});

describe("statusChangeKind", () => {
  it("names drops, re-adds and completions", () => {
    expect(statusChangeKind("ACTIVE", "DROPPED")).toBe("DROPPED");
    expect(statusChangeKind("DROPPED", "ACTIVE")).toBe("READDED");
    expect(statusChangeKind("DROPPED", "PLANNED")).toBe("READDED");
    expect(statusChangeKind("ACTIVE", "COMPLETED")).toBe("COMPLETED");
    expect(statusChangeKind("PLANNED", "ACTIVE")).toBe("STATUS_CHANGED");
  });
});

describe("describeChange", () => {
  it("reads as a plain sentence", () => {
    expect(describeChange({ kind: "DETAILS_CHANGED", fromStatus: null, toStatus: null, details: { code: ["CS201", "CS2011"], credits: [null, "4"] } })).toBe(
      "Code changed from CS201 to CS2011; Credits set to 4",
    );
    expect(describeChange({ kind: "STATUS_CHANGED", fromStatus: "PLANNED", toStatus: "ACTIVE", details: null })).toBe(
      "Status changed from planned to active",
    );
    expect(describeChange({ kind: "READDED", fromStatus: "DROPPED", toStatus: "ACTIVE", details: null })).toBe("Added again after being dropped");
  });
});
