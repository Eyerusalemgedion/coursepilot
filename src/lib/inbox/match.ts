// Decides whether an announcement concerns this student, and says why.
//
// Plain code, not AI, so every reason is exact and testable (ADR-022). It
// compares the facts found in the text (extract.ts) with what the student
// entered in Studies and Courses (getAcademicProfile). When it can't tell, the
// answer is NEEDS_REVIEW, never a silent "not for you".

import { cohortKeys, normalizeCourseCode, termKeys, type ExtractedFact } from "./extract";

export type MatchProfile = {
  programs: {
    name: string;
    faculty: string | null;
    department: string | null;
    yearOfStudy: number | null;
    /** Batch, cohort or section as the student typed it (O2). */
    cohort?: string | null;
    institution?: { name: string; shortName: string | null };
  }[];
  activeCourses: { id: string; title: string; code: string | null }[];
  /** Courses the student dropped, with the date they dropped them (ADR-029). */
  droppedCourses?: { id: string; title: string; code: string | null; droppedOn: string | null }[];
  /** Terms whose dates cover today (O2). */
  currentTerms?: { name: string }[];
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

/** Two batch/term keys of the same kind that can be compared (same calendar for years). */
function comparable(a: string, b: string) {
  const [ka, ...ra] = a.split(":");
  const [kb, ...rb] = b.split(":");
  if (ka !== kb) return false;
  if (ka === "YEAR") return ra[1] === rb[1]; // "2016 E.C." vs "2023" (calendar unknown): not comparable
  if (ka === "SEASON") return true;
  return true;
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

  // A course the student dropped: say so, and treat it like a course they don't take.
  if (courseStatus === "none") {
    for (const course of profile.droppedCourses ?? []) {
      const code = course.code ? normalizeCourseCode(course.code) : null;
      const byCode = code ? codes.find((f) => f.value === code) : undefined;
      const byTitle = !byCode && course.title.trim().length >= MIN_TITLE_LENGTH && mentions(text, course.title.trim());
      if (byCode || byTitle) {
        const what = byCode ? `${byCode.evidence}, ${course.title},` : `“${course.title}”,`;
        reasons.push({ kind: "mismatch", text: `Mentions ${what} which you dropped${course.droppedOn ? ` on ${course.droppedOn}` : ""}` });
        courseStatus = "mismatch";
      }
    }
  }
  const droppedCodes = new Set((profile.droppedCourses ?? []).map((c) => (c.code ? normalizeCourseCode(c.code) : "")));
  const otherCodes = codes.filter((f) => !droppedCodes.has(f.value));
  if (courseStatus === "none" && otherCodes.length > 0) {
    const shown = list(otherCodes.map((c) => c.evidence));
    if (coursesWithCodes.length > 0) {
      courseStatus = "mismatch";
      reasons.push({ kind: "mismatch", text: `Mentions ${shown}, which ${otherCodes.length > 1 ? "aren't" : "isn't"} one of your active courses` });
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

  // ---- Batch or cohort: compared only when both use the same kind of label ------
  const cohortFacts = facts.filter((f) => f.name === "COHORT");
  const myCohorts = profile.programs.flatMap((p) => (p.cohort ? [{ raw: p.cohort, keys: cohortKeys(p.cohort).map((k) => k.key) }] : []));
  let cohortStatus: Status = "none";
  if (cohortFacts.length > 0) {
    const shown = list(cohortFacts.map((f) => `“${f.evidence}”`));
    const mine = list(myCohorts.map((c) => `“${c.raw}”`));
    const myKeys = myCohorts.flatMap((c) => c.keys);
    if (myCohorts.length === 0) {
      cohortStatus = "unknown";
      reasons.push({ kind: "unknown", text: `For ${shown}. Add your batch or cohort in Studies so CoursePilot can check.` });
    } else if (cohortFacts.some((f) => myKeys.includes(f.value))) {
      cohortStatus = "match";
      reasons.push({ kind: "match", text: `For ${shown}; your batch is ${mine}` });
    } else if (cohortFacts.some((f) => myKeys.some((k) => comparable(f.value, k)))) {
      cohortStatus = "mismatch";
      reasons.push({ kind: "mismatch", text: `For ${shown}; your batch is ${mine}` });
    } else {
      cohortStatus = "unknown";
      reasons.push({ kind: "unknown", text: `For ${shown}; your batch is ${mine}. CoursePilot can't compare these, so please check.` });
    }
  }

  // ---- Faculty or college: an audience, but names vary, so a mismatch is only a doubt --
  const facultyFacts = facts.filter((f) => f.name === "FACULTY");
  let facultyStatus: Status = "none";
  if (facultyFacts.length > 0) {
    const mineNames = profile.programs.map((p) => p.faculty).filter((f): f is string => Boolean(f));
    const matched = facultyFacts.find((f) => sameGroup(f.value, mineNames));
    if (matched) {
      facultyStatus = "match";
      reasons.push({ kind: "match", text: `Addressed to the ${matched.value}; your faculty is ${list(mineNames)}` });
    } else if (mineNames.length > 0) {
      facultyStatus = "unknown";
      reasons.push({ kind: "unknown", text: `Mentions the ${list(facultyFacts.map((f) => f.value))}; your faculty is ${list(mineNames)}` });
    }
  }

  // ---- Semester or term: informative; a different term is a doubt, not a "no" ----
  const termFacts = facts.filter((f) => f.name === "TERM");
  let termDoubt = false;
  if (termFacts.length > 0) {
    const current = profile.currentTerms ?? [];
    const currentKeys = current.flatMap((t) => termKeys(t.name).map((k) => k.key));
    const shown = list(termFacts.map((f) => f.evidence));
    if (termFacts.some((f) => currentKeys.includes(f.value))) {
      reasons.push({ kind: "match", text: `About ${shown}, your current term (${list(current.map((t) => t.name))})` });
    } else if (currentKeys.length > 0 && termFacts.some((f) => currentKeys.some((k) => comparable(f.value, k)))) {
      termDoubt = true;
      reasons.push({ kind: "unknown", text: `About ${shown}; your current term is ${list(current.map((t) => t.name))}. It may be about another term.` });
    }
  }

  // ---- Institution: the student's own institution named in the text ------------
  const institutions = profile.programs.flatMap((p) => (p.institution ? [p.institution] : []));
  const named = institutions.find(
    (i) => (i.shortName && i.shortName.trim().length >= 2 && new RegExp(`(^|[^A-Za-z0-9])${escapeRegExp(i.shortName.trim())}($|[^A-Za-z0-9])`).test(text)) || mentions(text, i.name.trim()),
  );
  if (named) reasons.push({ kind: "match", text: `Mentions ${named.shortName ?? named.name}, your institution` });

  let audienceStatus: Status = "none";
  if (groupStatus === "mismatch" || yearStatus === "mismatch" || cohortStatus === "mismatch") audienceStatus = "mismatch";
  else if (groupStatus === "match" || yearStatus === "match" || cohortStatus === "match" || facultyStatus === "match" || forAll) audienceStatus = "match";
  else if (groupStatus === "unknown" || yearStatus === "unknown" || cohortStatus === "unknown" || facultyStatus === "unknown") audienceStatus = "unknown";

  // ---- Decision -------------------------------------------------------------------
  let relevance: RelevanceResult["relevance"];
  if (courseStatus === "match") relevance = "RELEVANT";
  else if (audienceStatus === "match" && courseStatus === "mismatch") relevance = "NEEDS_REVIEW";
  // Audience says "you", but a faculty, batch or term doubt remains: let the student check.
  else if (audienceStatus === "match" && (termDoubt || facultyStatus === "unknown" || cohortStatus === "unknown")) relevance = "NEEDS_REVIEW";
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
