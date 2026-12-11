// Which terms are "current". Worked out from the dates the student entered,
// never stored, so it can't go stale (ADR-028). Pure and unit-tested.

type Dated = { startDate: Date; endDate: Date };

/** Rows (terms, academic years) whose start and end dates (inclusive) contain `today` (a DATE at UTC midnight). */
export function currentByDates<T extends Dated>(terms: T[], today: Date): T[] {
  const t = today.getTime();
  return terms.filter((term) => term.startDate.getTime() <= t && t <= term.endDate.getTime());
}
