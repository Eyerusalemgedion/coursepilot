// Search helpers shared by the search service and its page (H5, ADR-041).
// Pure functions: no database, so they are easy to test with any language.

/** Ethiopic punctuation (U+1360–U+1368): word space ፡, full stop ።, comma ፣ and the rest. */
const ETHIOPIC_PUNCTUATION = /[፠-፨]/g;
/** Anything that isn't a letter, a combining mark or a digit separates words. */
const SEPARATOR = /[^\p{L}\p{M}\p{N}]+/u;

export const MAX_SEARCH_LENGTH = 200;
const MAX_TERMS = 8;
const MAX_TERM_LENGTH = 64;

/** Splits text into lowercase words, the way the database index does. */
export function words(text: string): string[] {
  return text.normalize("NFC").replace(ETHIOPIC_PUNCTUATION, " ").toLowerCase().split(SEPARATOR).filter(Boolean);
}

/** The distinct words of a search, at most 8, each at most 64 characters. */
export function searchTerms(query: string): string[] {
  const out: string[] = [];
  for (const w of words(query.slice(0, MAX_SEARCH_LENGTH))) {
    const term = w.slice(0, MAX_TERM_LENGTH);
    if (!out.includes(term)) out.push(term);
    if (out.length === MAX_TERMS) break;
  }
  return out;
}

/**
 * The Postgres tsquery for the terms: every word must appear, each as the
 * start of a word ("rec" finds "recursion"). The terms hold only letters,
 * marks and digits, so nothing in them can change the query's meaning; the
 * string is still passed as a parameter, never pasted into SQL.
 */
export function toPrefixQuery(terms: string[]): string {
  return terms.map((t) => `${t}:*`).join(" & ");
}

export type Snippet = { before: string; match: string; after: string };

/**
 * The part of `text` around the first word that starts with one of the terms,
 * or null if none does. Whitespace is collapsed; about `size` characters are kept.
 */
export function snippet(text: string, terms: string[], size = 160): Snippet | null {
  if (!terms.length) return null;
  const flat = text.normalize("NFC").replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  // Walk the words in order, keeping their positions in the original text.
  const re = /[\p{L}\p{M}\p{N}]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(lower))) {
    const term = terms.find((t) => m![0].startsWith(t));
    if (!term) continue;
    const start = m.index;
    const end = start + m[0].length;
    const room = Math.max(0, size - (end - start));
    let from = Math.max(0, start - Math.floor(room / 3));
    let to = Math.min(flat.length, end + (room - (start - from)));
    // Don't cut words in half at either end.
    if (from > 0) {
      const space = flat.indexOf(" ", from);
      if (space !== -1 && space < start) from = space + 1;
    }
    if (to < flat.length) to = Math.max(end, flat.lastIndexOf(" ", to));
    return {
      before: (from > 0 ? "…" : "") + flat.slice(from, start),
      match: flat.slice(start, end),
      after: flat.slice(end, to) + (to < flat.length ? "…" : ""),
    };
  }
  return null;
}

/** Fields of a result that contain a match, in the order given, with a snippet each. */
export function matchedFields<K extends string>(fields: [K, string | null | undefined][], terms: string[]) {
  const out: { field: K; snippet: Snippet }[] = [];
  for (const [field, text] of fields) {
    if (!text) continue;
    const s = snippet(text, terms);
    if (s) out.push({ field, snippet: s });
  }
  return out;
}
