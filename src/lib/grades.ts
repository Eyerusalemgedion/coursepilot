// Course grade from the results the user entered. Pure function, tested in
// grades.test.ts. It never guesses: results without a numeric score (only a
// letter grade) are not counted, and the caller shows what the number is based on.

export type GradeItem = { weight: number | null; score: number | null; maxScore: number | null };

export type GradeSummary =
  | {
      /** 0-100, rounded to one decimal. */
      percent: number;
      /** "weighted": every counted result has a weight. "unweighted": plain average. */
      basis: "weighted" | "unweighted";
      /** Results that were counted. */
      counted: number;
      /** Sum of the counted weights (only for "weighted"). */
      weightCovered: number | null;
    }
  | null;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function courseGradeSummary(items: GradeItem[]): GradeSummary {
  const scored = items.filter(
    (i): i is GradeItem & { score: number; maxScore: number } => i.score !== null && i.maxScore !== null && i.maxScore > 0,
  );
  if (scored.length === 0) return null;

  // Weighted only if every scored item has a positive weight; mixing weighted
  // and unweighted results would make the number meaningless.
  const allWeighted = scored.every((i) => i.weight !== null && i.weight > 0);
  if (allWeighted) {
    const totalWeight = scored.reduce((sum, i) => sum + (i.weight as number), 0);
    const weighted = scored.reduce((sum, i) => sum + (i.weight as number) * (i.score / i.maxScore), 0);
    return { percent: round1((weighted / totalWeight) * 100), basis: "weighted", counted: scored.length, weightCovered: round1(totalWeight) };
  }

  const average = scored.reduce((sum, i) => sum + i.score / i.maxScore, 0) / scored.length;
  return { percent: round1(average * 100), basis: "unweighted", counted: scored.length, weightCovered: null };
}
