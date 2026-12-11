import { describe, expect, it } from "vitest";
import { extract } from "./extract";
import { matchAnnouncement, type MatchProfile } from "./match";

// The brief's example student: fourth-year Computer Science.
const student: MatchProfile = {
  programs: [{ name: "Computer Science", faculty: "Informatics", department: "Computer Science", yearOfStudy: 4 }],
  activeCourses: [
    { id: "c1", title: "Distributed Systems", code: "CS 401" },
    { id: "c2", title: "Compiler Design", code: null },
  ],
};

const run = (text: string, profile: MatchProfile = student) => matchAnnouncement(text, extract(text).facts, profile);

describe("matchAnnouncement", () => {
  it("is relevant when it mentions one of the student's course codes, and links the course", () => {
    const r = run("CS401 assignment 2 is due 15 December 2026");
    expect(r.relevance).toBe("RELEVANT");
    expect(r.courseLinks).toEqual([{ courseId: "c1", reason: "Mentions CS401, your course Distributed Systems" }]);
  });

  it("links a course by its title when it has no code", () => {
    const r = run("Compiler Design lab is cancelled this week");
    expect(r.relevance).toBe("RELEVANT");
    expect(r.courseLinks[0]).toMatchObject({ courseId: "c2" });
  });

  it("is relevant for all students, all CS students and 4th-year CS students", () => {
    expect(run("Registration opens Monday for all students").relevance).toBe("RELEVANT");
    expect(run("Dear Computer Science students, the lab is open").relevance).toBe("RELEVANT");
    const r = run("All 4th year Computer Science students: project defence schedule");
    expect(r.relevance).toBe("RELEVANT");
    expect(r.reasons).toContainEqual({ kind: "match", text: "For year 4; you're in year 4" });
  });

  it("is not relevant for third-year Accounting students, and says why", () => {
    const r = run("Attention all 3rd year Accounting students: exam moved to Monday");
    expect(r.relevance).toBe("NOT_RELEVANT");
    expect(r.reasons).toEqual([
      { kind: "mismatch", text: "Addressed to Accounting students; your program is Computer Science" },
      { kind: "mismatch", text: "For year 3; you're in year 4" },
    ]);
  });

  it("is not relevant for another year of the student's own program", () => {
    expect(run("3rd year Computer Science students: lab groups are posted").relevance).toBe("NOT_RELEVANT");
  });

  it("is not relevant when it only names a course code the student doesn't take", () => {
    const r = run("ACC301 quiz on Thursday");
    expect(r.relevance).toBe("NOT_RELEVANT");
    expect(r.reasons[0].text).toBe("Mentions ACC301, which isn't one of your active courses");
  });

  it("needs review when signals conflict: their program, but a course they don't take", () => {
    expect(run("Computer Science students taking ACC301: quiz Thursday").relevance).toBe("NEEDS_REVIEW");
  });

  it("needs review when nothing can be matched, and never hides it", () => {
    const r = run("The library closes early on Friday");
    expect(r.relevance).toBe("NEEDS_REVIEW");
    expect(r.reasons).toEqual([
      { kind: "unknown", text: "No course, program or year in this announcement matched your profile, so please check it." },
    ]);
  });

  it("needs review, with a hint, when the student hasn't entered a program or courses", () => {
    const empty: MatchProfile = { programs: [], activeCourses: [] };
    const r = run("3rd year Accounting students: ACC301 exam", empty);
    expect(r.relevance).toBe("NEEDS_REVIEW");
    expect(r.reasons.every((x) => x.kind === "unknown")).toBe(true);
    expect(r.reasons.map((x) => x.text).join(" ")).toContain("Add your program in Studies");
  });

  it("doesn't match a short course title inside other words", () => {
    const profile: MatchProfile = { programs: [], activeCourses: [{ id: "x", title: "Art", code: null }] };
    expect(run("Smart campus party tonight", profile).courseLinks).toEqual([]);
  });

  describe("profile details added in O4", () => {
    const o4: MatchProfile = {
      programs: [
        {
          name: "Computer Science",
          faculty: "College of Natural and Computational Sciences",
          department: "Computer Science",
          yearOfStudy: 3,
          cohort: "2016 E.C. batch, Section B",
          institution: { name: "Addis Ababa University", shortName: "AAU" },
        },
      ],
      activeCourses: [{ id: "c1", title: "Distributed Systems", code: "CS401" }],
      droppedCourses: [{ id: "c9", title: "Numerical Analysis", code: "MATH 302", droppedOn: "3 Dec 2026" }],
      currentTerms: [{ name: "Semester II 2026" }],
    };

    it("says a dropped course was dropped, and doesn't count it as yours", () => {
      const r = run("MATH302 make-up quiz on Friday", o4);
      expect(r.relevance).toBe("NOT_RELEVANT");
      expect(r.courseLinks).toEqual([]);
      expect(r.reasons).toEqual([{ kind: "mismatch", text: "Mentions MATH302, Numerical Analysis, which you dropped on 3 Dec 2026" }]);
    });

    it("matches the student's batch, and rules out another batch of the same kind", () => {
      expect(run("Section B: lab moved to Thursday", o4)).toMatchObject({ relevance: "RELEVANT" });
      const other = run("2015 E.C. batch: graduation photos", o4);
      expect(other.relevance).toBe("NOT_RELEVANT");
      expect(other.reasons[0]).toMatchObject({ kind: "mismatch" });
    });

    it("keeps batches it can't compare for review instead of hiding them", () => {
      const r = run("Batch 14 orientation", o4);
      expect(r.relevance).toBe("NEEDS_REVIEW");
      expect(r.reasons[0].text).toContain("can't compare");
    });

    it("asks for a check when the batch is unknown", () => {
      const r = run("Section B: lab moved", { ...o4, programs: [{ ...o4.programs[0], cohort: null }] });
      expect(r.relevance).toBe("NEEDS_REVIEW");
      expect(r.reasons[0].text).toContain("Add your batch");
    });

    it("treats a faculty match as an audience match, and another faculty only as a doubt", () => {
      expect(run("College of Natural and Computational Sciences: library hours", o4).relevance).toBe("RELEVANT");
      const r = run("College of Business and Economics: library hours", o4);
      expect(r.relevance).toBe("NEEDS_REVIEW");
      expect(r.reasons[0]).toMatchObject({ kind: "unknown" });
    });

    it("uses the current term: same term is a match, another term is a doubt", () => {
      const same = run("All students: Semester II registration closes Friday", o4);
      expect(same.relevance).toBe("RELEVANT");
      expect(same.reasons.some((x) => x.text.startsWith("About Semester II, your current term"))).toBe(true);
      const other = run("All students: Semester I grade complaints", o4);
      expect(other.relevance).toBe("NEEDS_REVIEW");
    });

    it("notes the student's own institution", () => {
      const r = run("AAU: all students must update their ID", o4);
      expect(r.reasons).toContainEqual({ kind: "match", text: "Mentions AAU, your institution" });
    });
  });
});
