// Matching for the institution search (ADR-030). Plain, predictable rules:
// case, accents, punctuation and extra spaces are ignored; a query matches
// when it appears in the name, the short name or an alias.

export const MIN_QUERY_LENGTH = 2;

export function normalizeName(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type Searchable = { name: string; shortName: string | null; aliases?: string[] };

export function matchesQuery(item: Searchable, query: string): boolean {
  const q = normalizeName(query);
  if (q.length < MIN_QUERY_LENGTH) return false;
  return [item.name, item.shortName ?? "", ...(item.aliases ?? [])].some((text) => normalizeName(text).includes(q));
}

/** Exact short-name hits first ("AAU"), then names that start with the query, then the rest. */
export function rankMatches<T extends Searchable>(items: T[], query: string): T[] {
  const q = normalizeName(query);
  const score = (i: T) =>
    normalizeName(i.shortName ?? "") === q ? 0 : normalizeName(i.name).startsWith(q) ? 1 : 2;
  return items.filter((i) => matchesQuery(i, query)).sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
}
