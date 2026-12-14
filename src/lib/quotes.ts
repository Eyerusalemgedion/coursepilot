// Checking that a quote the AI gave really appears in the source text
// (ADR-043). Pure functions, tested in quotes.test.ts.
//
// The check forgives only differences that don't change the words: Unicode
// forms, letter case, runs of spaces and line breaks, curly vs straight
// quotes, dash styles, and Markdown symbols (a note's "**term**" may be
// quoted as "term"). Ethiopic word spaces and full stops are kept as they
// are, so an Amharic quote must match the Amharic text.

export const MIN_QUOTE_CHARS = 8;
export const MAX_QUOTE_CHARS = 300;

export function normalizeForQuote(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/…/g, "...")
    // Markdown emphasis, code, headings and quote markers.
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/** True when `quote` is long enough to mean something and appears in `source`. */
export function quoteAppearsIn(quote: string, normalizedSource: string): boolean {
  const q = normalizeForQuote(quote);
  if (q.length < MIN_QUOTE_CHARS || quote.length > MAX_QUOTE_CHARS) return false;
  return normalizedSource.includes(q);
}

export type KeyPoint = { point: string; quote: string };

/** Splits points into those whose quote is in the source and the rest. */
export function checkKeyPoints(points: KeyPoint[], source: string): { kept: KeyPoint[]; dropped: number } {
  const normalized = normalizeForQuote(source);
  const kept = points.filter((p) => p.point.trim() !== "" && quoteAppearsIn(p.quote, normalized));
  return { kept, dropped: points.length - kept.length };
}
