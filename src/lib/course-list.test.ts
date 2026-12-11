import { describe, expect, it } from "vitest";
import { MAX_ROWS, parseCourseList } from "./course-list";

const SLIP = `Course Code | Course Title | Cr.Hr
1. CS401 Distributed Systems 3
2) MATH 2010 - Linear Algebra II (4 Cr.Hr)
cs305\tDatabase Systems\t3\t5
ACC-301A Cost Accounting, 3 credits
Room 204 is the lab
CS401 Distributed Systems
Semester total 17`;

describe("parseCourseList", () => {
  const r = parseCourseList(SLIP);

  it("finds codes, titles and credits, and keeps each source line", () => {
    expect(r.drafts.map(({ code, title, credits, line }) => ({ code, title, credits, line }))).toEqual([
      { code: "CS401", title: "Distributed Systems", credits: "3", line: 2 },
      { code: "MATH2010", title: "Linear Algebra II", credits: "4", line: 3 },
      // Two numbers ("3 5": credit hours and ECTS) are unclear, so credits stay empty.
      { code: "CS305", title: "Database Systems", credits: null, line: 4 },
      { code: "ACC301A", title: "Cost Accounting", credits: "3", line: 5 },
    ]);
    expect(r.drafts[0].source).toBe("1. CS401 Distributed Systems 3");
  });

  it("lists lines it couldn't read instead of dropping them, and skips the header", () => {
    expect(r.unrecognised).toEqual([
      { line: 6, text: "Room 204 is the lab" },
      { line: 8, text: "Semester total 17" },
    ]);
  });

  it("keeps a course listed twice only once", () => {
    expect(r.drafts.filter((d) => d.code === "CS401")).toHaveLength(1);
  });

  it("never invents a title: a code alone gives an empty title to fill in", () => {
    expect(parseCourseList("CS999").drafts[0]).toMatchObject({ code: "CS999", title: "", credits: null });
  });

  it("ignores impossible credits", () => {
    expect(parseCourseList("CS101 Intro 99").drafts[0].credits).toBeNull();
  });

  it("stops at the row limit and says so", () => {
    const many = Array.from({ length: MAX_ROWS + 3 }, (_, i) => `CS${100 + i} Course ${i}`).join("\n");
    const p = parseCourseList(many);
    expect(p.drafts).toHaveLength(MAX_ROWS);
    expect(p.truncated).toBe(true);
  });
});
