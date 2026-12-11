// Decides whether an announcement concerns this student, and says why.
//
// Plain code, not AI, so every reason is exact and testable (ADR-022). It
// compares the facts found in the text (extract.ts) with what the student
// entered in Studies and Courses (getAcademicProfile). When it can't tell, the
// answer is NEEDS_REVIEW, never a silent "not for you".

import { normalizeCourseCode, type ExtractedFact } from "./extract";

export type MatchProfile = {
  programs: {
    name: string;
    faculty: string | null;
    department: string | null;
    yearOfStudy: number | null;
  }[];
  activeCourses: { id: string; title: string; code: string | null }[];
};

export type ReasonKind = "match" | "mismatch" | "unknown";
export type Reason = { kind: ReasonKind; text: string };
export type RelevanceResult = {
  relevance: "RELEVANT" | "NOT_RELEVANT" | "NEEDS_REVIEW";
  reasons: Reason[];
  courseLinks: { courseId: string; reason: string }[];
};

type Status = "match" | "mismatch" | "unknown" | "none";

// A course title must be at least this long to count as "mentioned", so short
// titles like "Art" don't match inside other words or sentences.
const MIN_TITLE_LENGTH = 6;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentions(text: string, phrase: string) {
  return new RegExp(`(^|[^A-Za-z0-9])${escapeRegExp(phrase)}($|[^A-Za-z0-9])`, "i").test(text);
}

function sameGroup(group: string, names: (string | null)[]) {
  const g = group.toLowerCase();
  return names.some((n) => {
    if (!n || n.trim().length < 3) return false;
    const name = n.toLowerCase().trim();
    return g.includes(name) || name.includes(g);
  });
}

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

export function matchAnnouncement(text: string, facts: ExtractedFact[], profile: MatchProfile): RelevanceResult {
  const reasons: Reason[] = [];
  const courseLinks: RelevanceResult["courseLinks"] = [];

  // ---- Courses: code first, then a clear mention of the course title ----------
  const codes = facts.filter((f) => f.name === "COURSE_CODE");
  for (const course of profile.activeCourses) {
    const code = course.code ? normalizeCourseCode(course.code) : null;
    const byCode = code ? codes.find((f) => f.value === code) : undefined;
    let reason: string | null = null;
    if (byCode) reason = `Mentions ${byCode.evidence}, your course ${course.title}`;
    else if (course.title.trim().length >= MIN_TITLE_LENGTH && mentions(text, course.title.trim()))
      reason = `Mentions “${course.title}”, one of your courses`;
    if (reason) {
      courseLinks.push({ courseId: course.id, reason });
      reasons.push({ kind: "match", text: reason });
    }
  }
  const coursesWithCodes = profile.activeCourses.filter((c) => c.code);
  let courseStatus: Status = courseLinks.length > 0 ? "match" : "none";
  if (courseStatus === "none" && codes.length > 0) {
    const shown = list(codes.map((c) => c.evidence));
    if (coursesWithCodes.length > 0) {
      courseStatus = "mismatch";
      reasons.push({ kind: "mismatch", text: `Mentions ${shown}, which ${codes.length > 1 ? "aren't" : "isn't"} one of your active courses` });
    } else {
      courseStatus = "unknown";
      reasons.push({ kind: "unknown", text: `Mentions ${shown}. Add course codes to your courses so CoursePilot can match them.` });
    }
  }

  // ---- Audience: program/department and year of study ----------------------------
  const programNames = profile.programs.map((p) => p.name);
  const groups = facts.filter((f) => f.name === "AUDIENCE" && f.value !== "ALL");
  const forAll = facts.find((f) => f.name === "AUDIENCE" && f.value === "ALL");
  let groupStatus: Status = "none";
  if (groups.length > 0) {
    const matched = groups.find((g) =>
      profile.programs.some((p) => sameGroup(g.value, [p.name, p.department, p.faculty])),
    );
    if (matched) {
      const program = profile.programs.find((p) => sameGroup(matched.value, [p.name, p.department, p.faculty]))!;
      groupStatus = "match";
      reasons.push({ kind: "match", text: `Addressed to ${matched.value} students; your program is ${program.name}` });
    } else if (profile.programs.length > 0) {
      groupStatus = "mismatch";
      reasons.push({
        kind: "mismatch",
        text: `Addressed to ${list(groups.map((g) => g.value))} students; your program is ${list(programNames)}`,
      });
    } else {
      groupStatus = "unknown";
      reasons.push({
        kind: "unknown",
        text: `Addressed to ${list(groups.map((g) => g.value))} students. Add your program in Studies so CoursePilot can check.`,
      });
    }
  }

  const years = facts.filter((f) => f.name === "YEAR_OF_STUDY").map((f) => Number(f.value));
  const myYears = profile.programs.map((p) => p.yearOfStudy).filter((y): y is number => y !== null);
  let yearStatus: Status = "none";
  if (years.length > 0) {
    const shown = list(years.map((y) => `year ${y}`));
    if (myYears.length === 0) {
      yearStatus = "unknown";
      reasons.push({ kind: "unknown", text: `For ${shown}. Add your year of study in Studies so CoursePilot can check.` });
    } else if (years.some((y) => myYears.includes(y))) {
      yearStatus = "match";
      reasons.push({ kind: "match", text: `For ${shown}; you're in year ${list(myYears.map(String))}` });
    } else {
      yearStatus = "mismatch";
      reasons.push({ kind: "mismatch", text: `For ${shown}; you're in year ${list(myYears.map(String))}` });
    }
  }

  if (forAll) reasons.push({ kind: "match", text: `Addressed to ${forAll.evidence.toLowerCase()}` });

  let audienceStatus: Status = "none";
  if (groupStatus === "mismatch" || yearStatus === "mismatch") audienceStatus = "mismatch";
  else if (groupStatus === "match" || yearStatus === "match" || forAll) audienceStatus = "match";
  else if (groupStatus === "unknown" || yearStatus === "unknown") audienceStatus = "unknown";

  // ---- Decision -------------------------------------------------------------------
  let relevance: RelevanceResult["relevance"];
  if (courseStatus === "match") relevance = "RELEVANT";
  else if (audienceStatus === "match" && courseStatus === "mismatch") relevance = "NEEDS_REVIEW";
  else if (audienceStatus === "match") relevance = "RELEVANT";
  else if (audienceStatus === "mismatch" || courseStatus === "mismatch") relevance = "NOT_RELEVANT";
  else relevance = "NEEDS_REVIEW";

  if (relevance === "NEEDS_REVIEW" && !reasons.some((r) => r.kind !== "match")) {
    reasons.push({
      kind: "unknown",
      text:
        profile.programs.length === 0 && profile.activeCourses.length === 0
          ? "Add your program and courses so CoursePilot can tell what's for you."
          : "No course, program or year in this announcement matched your profile, so please check it.",
    });
  }

  return { relevance, reasons, courseLinks };
}
