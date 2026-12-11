// The institution directory (ADR-030): a short list, checked by hand.
//
// To add a university, add one entry here and open a PR. `npm run db:seed`
// upserts every entry by `slug`, so running it again is safe and never
// touches students' own institution rows.
//
// Rules for entries:
// - Public facts only: the name as the institution writes it, a short name
//   students actually use, former names or common spellings as aliases.
// - `slug` never changes once released (it is how the seed finds the row).
// - `website` only after someone opened it and checked it is the
//   institution's own site; say so in `source`.
// - To retire an entry, set `active: false`. Never delete it: students'
//   rows may point to it.
// - Don't import third-party lists unless their license allows it. The Hipo
//   university-domains-list had no license file on 2026-12-11, so it is not used.

export type DirectoryEntry = {
  slug: string;
  name: string;
  shortName: string | null;
  aliases: string[];
  country: string;
  website: string | null;
  source: string;
  active?: boolean;
};

const STARTER = "Starter list, typed by the CoursePilot developer on 2026-12-11; website not checked yet.";

export const INSTITUTION_DIRECTORY: DirectoryEntry[] = [
  { slug: "et-addis-ababa-university", name: "Addis Ababa University", shortName: "AAU", aliases: [], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-addis-ababa-science-and-technology-university", name: "Addis Ababa Science and Technology University", shortName: "AASTU", aliases: [], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-adama-science-and-technology-university", name: "Adama Science and Technology University", shortName: "ASTU", aliases: [], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-bahir-dar-university", name: "Bahir Dar University", shortName: "BDU", aliases: ["Bahirdar University"], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-university-of-gondar", name: "University of Gondar", shortName: "UoG", aliases: ["Gondar University"], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-mekelle-university", name: "Mekelle University", shortName: "MU", aliases: ["Mekele University"], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-jimma-university", name: "Jimma University", shortName: "JU", aliases: [], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-hawassa-university", name: "Hawassa University", shortName: null, aliases: ["Awassa University"], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-haramaya-university", name: "Haramaya University", shortName: null, aliases: ["Alemaya University"], country: "Ethiopia", website: null, source: STARTER },
  { slug: "et-arba-minch-university", name: "Arba Minch University", shortName: "AMU", aliases: [], country: "Ethiopia", website: null, source: STARTER },
];
