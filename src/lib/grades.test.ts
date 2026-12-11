import { describe, expect, it } from "vitest";
import { courseGradeSummary } from "./grades";

describe("courseGradeSummary", () => {
  it("returns null when there are no numeric results", () => {
    expect(courseGradeSummary([])).toBeNull();
    expect(courseGradeSummary([{ weight: 20, score: null, maxScore: null }])).toBeNull();
  });

  it("weights results by their share of the grade", () => {
    // 90% on a 20% quiz and 70% on a 30% midterm -> (18 + 21) / 50 = 78%.
    const summary = courseGradeSummary([
      { weight: 20, score: 18, maxScore: 20 },
      { weight: 30, score: 70, maxScore: 100 },
      { weight: 50, score: null, maxScore: null }, // final not taken yet
    ]);
    expect(summary).toEqual({ percent: 78, basis: "weighted", counted: 2, weightCovered: 50 });
  });

  it("falls back to a plain average if any counted result has no weight", () => {
    const summary = courseGradeSummary([
      { weight: 20, score: 9, maxScore: 10 },
      { weight: null, score: 6, maxScore: 10 },
    ]);
    expect(summary).toEqual({ percent: 75, basis: "unweighted", counted: 2, weightCovered: null });
  });

  it("rounds to one decimal", () => {
    expect(courseGradeSummary([{ weight: null, score: 2, maxScore: 3 }])?.percent).toBe(66.7);
  });
});
