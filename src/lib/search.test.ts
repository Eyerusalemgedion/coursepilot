import { describe, expect, it } from "vitest";
import { matchedFields, searchTerms, snippet, toPrefixQuery, words } from "./search";

describe("search terms (ADR-041)", () => {
  it("splits on spaces and punctuation, lowercases, dedupes and caps the terms", () => {
    expect(searchTerms("  Recursion's BASE-case  recursion ")).toEqual(["recursion", "s", "base", "case"]);
    expect(searchTerms("a b c d e f g h i j")).toHaveLength(8);
    expect(searchTerms("x".repeat(100))[0]).toHaveLength(64);
    expect(searchTerms("   !!! ")).toEqual([]);
  });

  it("treats Ethiopic word spaces and full stops as separators and keeps Ethiopic letters", () => {
    expect(words("ሰላም ዓለም፡ትምህርት።")).toEqual(["ሰላም", "ዓለም", "ትምህርት"]);
    expect(searchTerms("ትምህርት፣ ቤት፤")).toEqual(["ትምህርት", "ቤት"]);
    // Afaan Oromo (Latin script with apostrophes) and Arabic-script text work the same way.
    expect(searchTerms("Barnoota bu'aa")).toEqual(["barnoota", "bu", "aa"]);
    expect(searchTerms("مرحبا بالعالم")).toEqual(["مرحبا", "بالعالم"]);
  });

  it("removes characters that mean something in a tsquery", () => {
    const q = toPrefixQuery(searchTerms("a & b | !c :* (d) <-> 'e'"));
    expect(q).toBe("a:* & b:* & c:* & d:* & e:*");
  });

  it("normalizes composed and decomposed letters the same way", () => {
    expect(searchTerms("Café")).toEqual(searchTerms("Café"));
  });
});

describe("snippets", () => {
  it("shows the first word that starts with a term, without cutting words", () => {
    const s = snippet("I keep forgetting the base case.  Recursion overflows the stack otherwise.", ["recur"], 40);
    expect(s?.match).toBe("Recursion");
    expect(s?.before.startsWith("…")).toBe(true);
    expect(s?.after.endsWith("…")).toBe(true);
    expect(snippet("nothing here", ["recur"])).toBeNull();
  });

  it("matches Amharic words by their beginning", () => {
    expect(snippet("ዛሬ ስለ ተደጋጋሚነት ተማርኩ።", ["ተደጋ"])?.match).toBe("ተደጋጋሚነት");
  });

  it("lists only the fields that match", () => {
    const out = matchedFields([["title", "Sorting"], ["confusedBy", "Why the stack overflows"], ["learned", null]], ["stack"]);
    expect(out.map((m) => m.field)).toEqual(["confusedBy"]);
  });
});
