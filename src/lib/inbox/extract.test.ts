import { describe, expect, it } from "vitest";
import {
  extract,
  extractAudiences,
  extractCohorts,
  extractCourseCodes,
  extractDates,
  extractFaculties,
  extractTerms,
  extractYears,
  normalizeForHash,
  titleFromText,
} from "./extract";

const values = (facts: { value: string }[]) => facts.map((f) => f.value);

describe("course codes", () => {
  it("finds codes in common spellings and keeps the exact words as evidence", () => {
    const facts = extractCourseCodes("Reminder for CS401 and MATH 2010 students. ACC-301A lab moved.");
    expect(values(facts)).toEqual(["CS401", "MATH2010", "ACC301A"]);
    expect(facts.map((f) => f.evidence)).toEqual(["CS401", "MATH 2010", "ACC-301A"]);
    expect(facts.every((f) => f.provenance === "STATED")).toBe(true);
  });

  it("ignores things that only look like codes", () => {
    expect(extractCourseCodes("Room 204, ROOM 204, DEC 2026, YEAR 2026, call 0911 223344, cs401")).toEqual([]);
  });
});

describe("audience and year", () => {
  it("reads the group and year from the brief's example", () => {
    const text = "Attention all 3rd year Accounting students: the exam is moved.";
    expect(values(extractAudiences(text))).toEqual(["Accounting"]);
    expect(values(extractYears(text))).toEqual(["3"]);
  });

  it("handles 'Dear ... students', 'fourth-year' and 'all students'", () => {
    expect(values(extractAudiences("Dear Computer Science students,"))).toEqual(["Computer Science"]);
    expect(values(extractYears("Fourth-year students only"))).toEqual(["4"]);
    expect(values(extractYears("Year 2 and year 3"))).toEqual(["2", "3"]);
    expect(values(extractAudiences("This applies to all students."))).toEqual(["ALL"]);
  });

  it("doesn't join words across lines into one group", () => {
    expect(values(extractAudiences("EXAM NOTICE\nSoftware Engineering students"))).toEqual(["Software Engineering"]);
  });

  it("finds nothing when no audience is written", () => {
    expect(extractAudiences("The library closes at 6pm.")).toEqual([]);
    expect(extractYears("Due 2026-12-15")).toEqual([]);
  });
});

describe("dates", () => {
  it("turns written dates with a year into ISO dates", () => {
    const facts = extractDates("Due 15 December 2026, review on December 20, 2026 and 2026-12-22.");
    expect(values(facts)).toEqual(["2026-12-22", "2026-12-15", "2026-12-20"]);
    expect(facts.map((f) => f.evidence)).toEqual(["2026-12-22", "15 December 2026", "December 20, 2026"]);
  });

  it("never guesses a missing year or the order of 03/04/2026", () => {
    expect(values(extractDates("Submit by 15th Dec"))).toEqual(["--12-15"]);
    expect(values(extractDates("Exam on 03/04/2026"))).toEqual(["03/04/2026"]);
  });

  it("doesn't read the word 'may' as a month", () => {
    expect(extractDates("Students may 2 times resubmit")).toEqual([]);
    expect(values(extractDates("Classes start May 4, 2027"))).toEqual(["2027-05-04"]);
  });
});

describe("extract", () => {
  it("guesses a category from keywords and marks it as a guess by keeping the keyword", () => {
    expect(extract("CS401 midterm exam on Friday")).toMatchObject({ category: "EXAMINATION", categoryEvidence: "midterm" });
    expect(extract("Lecture notes for week 3 are uploaded")).toMatchObject({ category: "MATERIAL" });
    expect(extract("CS401 class is in hall B")).toMatchObject({ category: "COURSE", categoryEvidence: "CS401" });
    expect(extract("Welcome back!")).toMatchObject({ category: "GENERAL", categoryEvidence: null });
  });

  it("uses the first line as the title, shortened", () => {
    expect(titleFromText("\n\n  Exam timetable  \nDetails...")).toBe("Exam timetable");
    expect(titleFromText("x".repeat(200))).toHaveLength(120);
  });

  it("normalizes text so the same notice pasted twice hashes the same", () => {
    expect(normalizeForHash("Exam  Moved\n\nto Monday ")).toBe(normalizeForHash("exam moved to monday"));
  });
});

describe("faculty, batch and term (O4)", () => {
  it("finds a faculty or college by its name", () => {
    const facts = extractFaculties("To all students of the College of Natural and Computational Sciences");
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ name: "FACULTY", provenance: "STATED" });
    expect(facts[0].value).toMatch(/^College of Natural and Computational Sciences/);
  });

  it("reads batches, cohorts and sections as comparable keys", () => {
    expect(values(extractCohorts("2016 E.C. batch students"))).toEqual(["YEAR:2016:EC"]);
    expect(values(extractCohorts("Batch 14 orientation"))).toEqual(["BATCH:14"]);
    expect(values(extractCohorts("Section B lab moved"))).toEqual(["SECTION:B"]);
    expect(values(extractCohorts("Our class of 2020 reunion"))).toEqual([]);
  });

  it("reads semesters and seasons", () => {
    expect(values(extractTerms("Semester II registration"))).toEqual(["SEM:2"]);
    expect(values(extractTerms("second semester timetable"))).toEqual(["SEM:2"]);
    expect(values(extractTerms("Fall 2026 add/drop"))).toEqual(["SEASON:FALL:2026"]);
  });
});
