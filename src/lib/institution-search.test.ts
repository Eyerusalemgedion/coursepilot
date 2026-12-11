import { describe, expect, it } from "vitest";
import { INSTITUTION_DIRECTORY } from "../../prisma/data/institutions";
import { matchesQuery, normalizeName, rankMatches } from "./institution-search";

describe("institution search", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(normalizeName("  Addis-Ababa   University ")).toBe("addis ababa university");
    expect(matchesQuery({ name: "Bahir Dar University", shortName: "BDU", aliases: ["Bahirdar University"] }, "bahirdar")).toBe(true);
    expect(matchesQuery({ name: "Haramaya University", shortName: null, aliases: ["Alemaya University"] }, "Alemaya")).toBe(true);
  });

  it("needs at least two characters", () => {
    expect(matchesQuery({ name: "Addis Ababa University", shortName: "AAU" }, "a")).toBe(false);
  });

  it("puts an exact short name first, then names starting with the query", () => {
    const items = [
      { name: "Addis Ababa Science and Technology University", shortName: "AASTU" },
      { name: "Addis Ababa University", shortName: "AAU" },
    ];
    expect(rankMatches(items, "AAU").map((i) => i.shortName)).toEqual(["AAU"]);
    expect(rankMatches(items, "addis").map((i) => i.shortName)).toEqual(["AASTU", "AAU"]);
  });
});

describe("directory data file", () => {
  it("has unique, stable slugs and only public facts", () => {
    const slugs = INSTITUTION_DIRECTORY.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const e of INSTITUTION_DIRECTORY) {
      expect(e.slug).toMatch(/^[a-z]{2}-[a-z0-9-]+$/);
      expect(e.name.trim()).toBe(e.name);
      expect(e.source.length).toBeGreaterThan(10);
      // A website is only listed once someone checked it, and says so.
      if (e.website) expect(e.source).toMatch(/website checked/i);
    }
  });
});
