import { describe, expect, it } from "vitest";
import { checkKeyPoints, normalizeForQuote, quoteAppearsIn } from "./quotes";

const source = `# Recursion

A **recursive function** calls itself on a smaller input.
Every recursion needs a “base case” that stops it — otherwise it never ends.

ተደጋጋሚነት፡ አንድ ተግባር ራሱን ሲጠራ ነው። መነሻ ሁኔታ ያስፈልጋል።`;

describe("quote check", () => {
  const n = normalizeForQuote(source);

  it("finds an exact quote", () => {
    expect(quoteAppearsIn("calls itself on a smaller input", n)).toBe(true);
  });

  it("forgives case, spacing, curly quotes, dashes and Markdown symbols", () => {
    expect(quoteAppearsIn("A recursive function calls itself", n)).toBe(true);
    expect(quoteAppearsIn('needs a "base case" that stops it - otherwise', n)).toBe(true);
    expect(quoteAppearsIn("EVERY   RECURSION\nneeds", n)).toBe(true);
  });

  it("matches Amharic text, including the Ethiopic word space and full stop", () => {
    expect(quoteAppearsIn("ተደጋጋሚነት፡ አንድ ተግባር ራሱን ሲጠራ ነው።", n)).toBe(true);
    expect(quoteAppearsIn("ተደጋጋሚነት አንድ ተግባር ራሱን ሲጠራ ነው", n)).toBe(false);
  });

  it("rejects invented, changed or trivially short quotes", () => {
    expect(quoteAppearsIn("recursion is always faster than loops", n)).toBe(false);
    expect(quoteAppearsIn("calls itself on a larger input", n)).toBe(false);
    expect(quoteAppearsIn("calls", n)).toBe(false);
    expect(quoteAppearsIn("…", n)).toBe(false);
    expect(quoteAppearsIn("x".repeat(301), normalizeForQuote("x".repeat(400)))).toBe(false);
  });

  it("keeps only points whose quote is found, and counts the rest", () => {
    const { kept, dropped } = checkKeyPoints(
      [
        { point: "Functions call themselves", quote: "calls itself on a smaller input" },
        { point: "Made up", quote: "recursion was invented in 1999" },
        { point: "", quote: "calls itself on a smaller input" },
      ],
      source,
    );
    expect(kept).toEqual([{ point: "Functions call themselves", quote: "calls itself on a smaller input" }]);
    expect(dropped).toBe(2);
  });
});
