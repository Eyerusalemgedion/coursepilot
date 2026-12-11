// "Paste your course list" (Phase 2C O7, ADR-028). Plain rules, no AI.
//
// The student pastes text from their registration slip or student portal. Each
// line with a course code becomes a *draft row*: code, title, credits, and the
// exact line it came from, so the student can check it. Lines without a code
// are listed as "not recognised", never dropped silently and never guessed.
// Nothing is saved here: the student reviews and edits the rows first. An AI
// source can produce the same DraftCourse shape later (O10).

import { extractCourseCodes, normalizeCourseCode, NOT_COURSE_PREFIXES } from "./inbox/extract";

export type DraftCourse = {
  code: string | null;
  title: string;
  credits: string | null;
  /** The pasted line, unchanged. */
  source: string;
  /** 1-based line number in the pasted text. */
  line: number;
};

export type CourseListParse = {
  drafts: DraftCourse[];
  unrecognised: { line: number; text: string }[];
  /** True when there were more rows than MAX_ROWS; the rest were left out. */
  truncated: boolean;
};

export const MAX_ROWS = 40;
export const MAX_TEXT = 5000;

// A code at the start of a line may be in any case ("cs 401 ..."): a slip
// starts each row with it. Elsewhere it must be upper case (see extract.ts).
const LEADING_CODE = /^([A-Za-z]{2,5})[ -]?(\d{3,4}[A-Za-z]?)\b/;
// "1.", "1)", "01", "#3" before the code.
const NUMBERING = /^(?:#?\d{1,2}[.)]?\s+)/;
// Credits written with a unit: "3 cr", "3 credits", "(3 Cr.Hr)", "5 ECTS", "Credit: 3".
const CREDITS_WITH_UNIT = /\(?\b(\d{1,2}(?:\.\d{1,2})?)\s*(?:cr(?:edit)?s?(?:\s*\.?\s*h(?:ou)?rs?)?|ch|ects)\b\.?\)?|\bcredits?\s*[:=]?\s*(\d{1,2}(?:\.\d{1,2})?)\b/i;
// Bare numbers at the end of a line: "Distributed Systems 3" or "... 3 5".
const TRAILING_NUMBERS = /(?:[\s|,;\t]+\d{1,2}(?:\.\d{1,2})?)+\s*$/;
// Header rows of a table.
const HEADER = /\b(course\s*(code|no|number)|code)\b.*\b(title|name)\b/i;

function clean(text: string) {
  return text
    .replace(/\t+/g, " ")
    .replace(/^[\s|:;,.\-–—·•]+|[\s|:;,.\-–—·•]+$/g, "")
    .replace(/\s*\|\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findCode(line: string): { code: string; match: string } | null {
  const lead = LEADING_CODE.exec(line);
  if (lead && !NOT_COURSE_PREFIXES.has(lead[1].toUpperCase())) return { code: normalizeCourseCode(lead[0]), match: lead[0] };
  const [fact] = extractCourseCodes(line);
  return fact ? { code: fact.value, match: fact.evidence } : null;
}

export function parseCourseList(text: string): CourseListParse {
  const drafts: DraftCourse[] = [];
  const unrecognised: CourseListParse["unrecognised"] = [];
  const seen = new Set<string>();
  let truncated = false;

  text
    .slice(0, MAX_TEXT)
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const source = raw.trim();
      if (!source) return;
      const line = source.replace(NUMBERING, "");
      if (HEADER.test(line) && !findCode(line)) return;
      const found = findCode(line);
      if (!found) {
        unrecognised.push({ line: i + 1, text: source });
        return;
      }
      if (seen.has(found.code)) return; // the same course twice in one paste
      seen.add(found.code);
      if (drafts.length >= MAX_ROWS) {
        truncated = true;
        return;
      }

      let rest = line.replace(found.match, " ");
      let credits: string | null = null;
      const unit = CREDITS_WITH_UNIT.exec(rest);
      if (unit) {
        credits = unit[1] ?? unit[2] ?? null;
        rest = rest.replace(unit[0], " ");
      } else {
        const trailing = TRAILING_NUMBERS.exec(rest);
        if (trailing) {
          const numbers = trailing[0].trim().split(/[\s|,;]+/).filter(Boolean);
          // One number: credits. Several ("3 5" = credit hours and ECTS): unclear, so left empty.
          if (numbers.length === 1) credits = numbers[0];
          rest = rest.slice(0, trailing.index);
        }
      }
      if (credits !== null && (Number(credits) <= 0 || Number(credits) > 30)) credits = null;
      const title = clean(rest);
      drafts.push({ code: found.code, title: /[A-Za-z]{2}/.test(title) ? title : "", credits, source, line: i + 1 });
    });

  return { drafts, unrecognised, truncated };
}
