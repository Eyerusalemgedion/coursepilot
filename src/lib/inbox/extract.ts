// Rules-based extraction for Academic Inbox (extractor "rules@1").
//
// It only reports what is literally in the text. Every STATED fact carries the
// exact words it came from (`evidence`), so the student can check it. The
// category is a keyword guess, so it is INFERRED. Nothing here fills in a
// course code, year, audience or date that the text does not contain.
// AI extraction will come later behind the same output shape (ADR-022).

export const RULES_EXTRACTOR = "rules@1";

export type Category =
  | "GENERAL"
  | "DEPARTMENT"
  | "COURSE"
  | "ASSIGNMENT"
  | "EXAMINATION"
  | "TIMETABLE"
  | "MATERIAL"
  | "ADMINISTRATIVE"
  | "EVENT"
  | "DEADLINE";

export type ExtractedFact = {
  name: "COURSE_CODE" | "AUDIENCE" | "YEAR_OF_STUDY" | "DATE" | "FACULTY" | "COHORT" | "TERM";
  value: string;
  provenance: "STATED" | "INFERRED";
  evidence: string;
};

export type Extraction = {
  title: string;
  facts: ExtractedFact[];
  category: Category;
  /** The words that suggested the category, or null for GENERAL. */
  categoryEvidence: string | null;
};

const TITLE_MAX = 120;

/** The first non-empty line, shortened. Not a summary: just the student's own text. */
export function titleFromText(text: string): string {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  const clean = line.replace(/\s+/g, " ");
  return clean.length <= TITLE_MAX ? clean : `${clean.slice(0, TITLE_MAX - 1).trimEnd()}…`;
}

/** "cs 401", "CS-401", "cs401" -> "CS401". Used for both announcements and the student's courses. */
export function normalizeCourseCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]+/g, "");
}

// 2-5 letters, optional space or dash, 3-4 digits, optional letter: CS401, MATH 2010, ACC-301A.
// Upper case only in the text, so ordinary words followed by numbers ("room 204") don't match.
const COURSE_CODE = /\b([A-Z]{2,5})[ -]?(\d{3,4}[A-Z]?)\b/g;
// Things that look like codes but aren't courses.
export const NOT_COURSE_PREFIXES = new Set([
  "ROOM", "PAGE", "TEL", "ISBN", "AD", "BC", "PM", "AM", "UTC", "GMT", "COVID", "YEAR", "EXAM", "NOTICE", "CLASS",
  "BLOCK", "LAB", "HALL", "BATCH", "SECTION", "GROUP", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP",
  "SEPT", "OCT", "NOV", "DEC", "JUNE", "JULY", "MARCH", "APRIL",
]);

const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7,
};
const YEAR_PATTERNS: RegExp[] = [
  /\b([1-7])(?:st|nd|rd|th)[ -]years?\b/gi,
  /\b(first|second|third|fourth|fifth|sixth|seventh)[ -]years?\b/gi,
  /\byear[ -]([1-7])\b/gi,
];

// "Computer Science students", "all 3rd year Accounting students", "all students".
// The group name is 1-4 capitalised words (allowing "and"/"&"/"of").
const GROUP_WORD = String.raw`[A-Z][A-Za-z]+`;
const GROUP = String.raw`${GROUP_WORD}(?:[ \t]+(?:and|&|of|${GROUP_WORD})){0,4}`;
const AUDIENCE = new RegExp(
  String.raw`\b(?:all\s+)?(?:(?:[1-7](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh)[ -]years?[ \t]+)?(${GROUP})[ \t]+(?:students|majors|class)\b`,
  "g",
);
const ALL_STUDENTS = /\ball\s+(?:the\s+)?students\b/gi;
// Words that can start a sentence and precede "students" without naming a group.
const NOT_A_GROUP = new Set(["All", "Dear", "The", "Our", "Those", "These", "Attention", "Hello", "Hi", "For", "To", "Graduating", "New", "Current", "International", "Final", "Year", "Please"]);

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const DATE_PATTERNS: { re: RegExp; parse: (m: RegExpExecArray) => string }[] = [
  // 2026-12-15
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, parse: (m) => isoIfValid(+m[1], +m[2], +m[3]) ?? m[0] },
  // 15 December 2026, 15th Dec, 15 Dec. 2026
  {
    re: new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH}\.?(?:,?\s+(\d{4}))?\b`, "gi"),
    parse: (m) => monthDate(+m[1], m[2], m[3]),
  },
  // December 15, 2026 / Dec 15th
  {
    re: new RegExp(String.raw`\b${MONTH}\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b`, "gi"),
    parse: (m) => monthDate(+m[2], m[1], m[3]),
  },
  // 15/12/2026 or 12/15/2026: the order differs by country, so it stays as written.
  { re: /\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/g, parse: (m) => m[0] },
];

const CATEGORY_RULES: { category: Category; re: RegExp }[] = [
  { category: "EXAMINATION", re: /\b(exam(?:ination)?s?|mid-?terms?|finals? exam|quiz(?:zes)?|re-?sit)\b/i },
  { category: "ASSIGNMENT", re: /\b(assignments?|homework|submissions?|submit|lab reports?|term papers?)\b/i },
  { category: "TIMETABLE", re: /\b(timetable|schedule|rescheduled|postponed|moved to|class(?:es)? (?:is|are|will be) cancell?ed|make-?up class)\b/i },
  { category: "MATERIAL", re: /\b(lecture notes?|slides|handouts?|reading list|course materials?|materials)\b/i },
  { category: "DEADLINE", re: /\b(deadline|due date|due by|last day)\b/i },
  { category: "ADMINISTRATIVE", re: /\b(registration|register|tuition|fees?|id cards?|clearance|add\/drop|enrol?ment)\b/i },
  { category: "EVENT", re: /\b(seminar|workshop|webinar|conference|orientation|ceremony|hackathon|career fair)\b/i },
];

function isoIfValid(y: number, mo: number, d: number): string | null {
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** A full ISO date if the year is written; otherwise "MM-DD" with no year, never a guessed one. */
function monthDate(day: number, monthText: string, yearText: string | undefined): string {
  const month = MONTHS.findIndex((m) => m.startsWith(monthText.toLowerCase().slice(0, 3))) + 1;
  if (yearText) return isoIfValid(+yearText, month, day) ?? `${yearText}-${pad(month)}-${pad(day)}`;
  return `--${pad(month)}-${pad(day)}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

function pushUnique(facts: ExtractedFact[], fact: ExtractedFact) {
  if (!facts.some((f) => f.name === fact.name && f.value === fact.value)) facts.push(fact);
}

export function extractCourseCodes(text: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  for (const m of text.matchAll(COURSE_CODE)) {
    if (NOT_COURSE_PREFIXES.has(m[1])) continue;
    pushUnique(facts, { name: "COURSE_CODE", value: normalizeCourseCode(m[0]), provenance: "STATED", evidence: m[0] });
  }
  return facts;
}

export function extractYears(text: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  for (const re of YEAR_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const raw = m[1].toLowerCase();
      const year = ORDINAL_WORDS[raw] ?? Number(raw);
      pushUnique(facts, { name: "YEAR_OF_STUDY", value: String(year), provenance: "STATED", evidence: m[0] });
    }
  }
  return facts;
}

export function extractAudiences(text: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  for (const m of text.matchAll(ALL_STUDENTS)) {
    pushUnique(facts, { name: "AUDIENCE", value: "ALL", provenance: "STATED", evidence: m[0] });
  }
  for (const m of text.matchAll(AUDIENCE)) {
    // Drop leading words that aren't part of a group name ("Dear Computer Science students").
    const words = m[1].split(/\s+/);
    while (words.length > 0 && NOT_A_GROUP.has(words[0])) words.shift();
    if (words.length === 0) continue;
    const group = words.join(" ");
    pushUnique(facts, { name: "AUDIENCE", value: group, provenance: "STATED", evidence: m[0] });
  }
  return facts;
}

// "College of Natural Sciences", "Faculty of Technology", "School of Law".
const FACULTY = new RegExp(String.raw`\b(?:Faculty|College|School|Institute)\s+of\s+(?:the\s+)?${GROUP}`, "g");

export function extractFaculties(text: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  for (const m of text.matchAll(FACULTY)) {
    // Trim a trailing "students" style word captured by the group pattern.
    const phrase = m[0].replace(/\s+(?:students|majors|class)$/i, "");
    pushUnique(facts, { name: "FACULTY", value: phrase, provenance: "STATED", evidence: phrase });
  }
  return facts;
}

// Batch, cohort or section, normalized to a comparable key (also used for the
// student's own `Program.cohort`). Calendars are kept as written: "2016 E.C."
// is never converted to a Gregorian year.
//   YEAR:<yyyy>:<EC|GC|> , BATCH:<n> , SECTION:<x>
const CAL = String.raw`(?:\s*(E\.?\s?C\.?|G\.?\s?C\.?)(?![A-Za-z]))?`;
const COHORT_PATTERNS: { re: RegExp; key: (m: RegExpExecArray) => string }[] = [
  { re: new RegExp(String.raw`\b((?:19|20)\d{2})${CAL}\s+(?:batch|entry|intake|cohort|entrants)\b`, "gi"), key: (m) => `YEAR:${m[1]}:${cal(m[2])}` },
  { re: new RegExp(String.raw`\b(?:batch|cohort|intake)\s+(?:of\s+)?((?:19|20)\d{2})${CAL}`, "gi"), key: (m) => `YEAR:${m[1]}:${cal(m[2])}` },
  { re: /\bbatch\s+(\d{1,3})\b(?!\d)/gi, key: (m) => `BATCH:${Number(m[1])}` },
  { re: /\b[Ss]ection\s+([A-Z]|\d{1,2})\b/g, key: (m) => `SECTION:${m[1].toUpperCase()}` },
];
const cal = (raw: string | undefined) => (raw ? raw.replace(/[.\s]/g, "").toUpperCase() : "");

export function cohortKeys(text: string): { key: string; evidence: string }[] {
  const out: { key: string; evidence: string }[] = [];
  for (const { re, key } of COHORT_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const k = key(m);
      if (!out.some((o) => o.key === k)) out.push({ key: k, evidence: m[0].trim() });
    }
  }
  return out;
}

export function extractCohorts(text: string): ExtractedFact[] {
  return cohortKeys(text).map((c) => ({ name: "COHORT" as const, value: c.key, provenance: "STATED" as const, evidence: c.evidence }));
}

// Semester or term: SEM:<n> or SEASON:<NAME>:<yyyy>. Also applied to the student's term names.
const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, one: 1, two: 2, three: 3, first: 1, second: 2, third: 3, "1st": 1, "2nd": 2, "3rd": 3 };
const TERM_PATTERNS: { re: RegExp; key: (m: RegExpExecArray) => string }[] = [
  { re: /\b(?:semester|term)\s+(iii|ii|i|[1-3]|one|two|three)\b/gi, key: (m) => `SEM:${ROMAN[m[1].toLowerCase()] ?? Number(m[1])}` },
  { re: /\b(first|second|third|1st|2nd|3rd)\s+(?:semester|term)\b/gi, key: (m) => `SEM:${ROMAN[m[1].toLowerCase()]}` },
  { re: /\b(fall|autumn|spring|summer|winter)\s+(?:semester\s+|term\s+)?((?:19|20)\d{2})\b/gi, key: (m) => `SEASON:${m[1].toUpperCase() === "AUTUMN" ? "FALL" : m[1].toUpperCase()}:${m[2]}` },
];

export function termKeys(text: string): { key: string; evidence: string }[] {
  const out: { key: string; evidence: string }[] = [];
  for (const { re, key } of TERM_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const k = key(m);
      if (!out.some((o) => o.key === k)) out.push({ key: k, evidence: m[0] });
    }
  }
  return out;
}

export function extractTerms(text: string): ExtractedFact[] {
  return termKeys(text).map((t) => ({ name: "TERM" as const, value: t.key, provenance: "STATED" as const, evidence: t.evidence }));
}

export function extractDates(text: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  const taken: [number, number][] = [];
  for (const { re, parse } of DATE_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      // Skip a match inside one already found ("15 December 2026" also contains "December 2026").
      if (taken.some(([s, e]) => start < e && end > s)) continue;
      // "you may 2..." is not a date; the month May is written with a capital.
      if (/\bmay\b/.test(m[0])) continue;
      taken.push([start, end]);
      pushUnique(facts, { name: "DATE", value: parse(m), provenance: "STATED", evidence: m[0] });
    }
  }
  return facts;
}

export function guessCategory(text: string, facts: ExtractedFact[]): { category: Category; evidence: string | null } {
  for (const rule of CATEGORY_RULES) {
    const m = rule.re.exec(text);
    if (m) return { category: rule.category, evidence: m[0] };
  }
  const code = facts.find((f) => f.name === "COURSE_CODE");
  if (code) return { category: "COURSE", evidence: code.evidence };
  const group = facts.find((f) => f.name === "AUDIENCE" && f.value !== "ALL");
  if (group) return { category: "DEPARTMENT", evidence: group.evidence };
  return { category: "GENERAL", evidence: null };
}

export function extract(text: string): Extraction {
  const facts = [
    ...extractCourseCodes(text),
    ...extractAudiences(text),
    ...extractYears(text),
    ...extractFaculties(text),
    ...extractCohorts(text),
    ...extractTerms(text),
    ...extractDates(text),
  ];
  const { category, evidence } = guessCategory(text, facts);
  return { title: titleFromText(text), facts, category, categoryEvidence: evidence };
}

/** Lower-case, collapse whitespace. Two pastes of the same notice hash the same. */
export function normalizeForHash(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}
