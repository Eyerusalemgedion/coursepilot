import "server-only";
import { fileSelect } from "@/modules/library/service";
import { db } from "@/server/db";
import { matchedFields, searchTerms, toPrefixQuery } from "@/lib/search";
import { hasFilters, type JournalFilter } from "./schema";
import { listInclude, timelineWhere } from "./service";

// Full-text search over the student's journal entries, Library entries and
// topics (Phase 4, H5; ADR-041). Postgres finds and ranks matches with the
// indexes from the `search_indexes` migration; Prisma then loads the rows
// with the usual ownership filter, and the H2 filters narrow journal entries.
//
// Every query filters by `userId`. The search text reaches SQL only as a bound
// parameter (tagged-template $queryRaw), never pasted into the statement.

export const SEARCH_RESULTS_PER_GROUP = 30;
/** How many ranked entry matches are considered before the H2 filters apply. */
const ENTRY_CANDIDATES = 500;

export const ENTRY_FIELD_LABELS = {
  title: "Title",
  description: "Description",
  learned: "What I learned",
  practiced: "What I practiced",
  confusedBy: "What confused me",
  nextSteps: "Next steps",
} as const;

export const RESOURCE_FIELD_LABELS = {
  title: "Title",
  author: "Author",
  domain: "Website",
  description: "Note or description",
  extractedText: "Text from the file",
} as const;

type Ranked = { id: string; rank: number };

export async function searchLearning(userId: string, opts: { query: string; filter?: JournalFilter; timeZone: string }) {
  const terms = searchTerms(opts.query);
  const filter = opts.filter ?? {};
  const filtered = hasFilters(filter);
  if (!terms.length) return { terms, filtered, entries: [], entryCount: 0, resources: [], topics: [] };
  const tsq = toPrefixQuery(terms);

  const [entryIds, resourceIds, topicIds] = await Promise.all([
    db.$queryRaw<Ranked[]>`
      SELECT a."id", ts_rank(cp_activity_search(a."title", a."description", a."learned", a."practiced", a."confusedBy", a."nextSteps"), q)::float8 AS "rank"
      FROM "learning_activity" a, to_tsquery('simple', ${tsq}) q
      WHERE a."userId" = ${userId}
        AND cp_activity_search(a."title", a."description", a."learned", a."practiced", a."confusedBy", a."nextSteps") @@ q
      ORDER BY "rank" DESC, a."occurredAt" DESC, a."id" DESC
      LIMIT ${ENTRY_CANDIDATES}`,
    // Filters narrow journal entries only, so Library entries and topics are left out while they're on.
    filtered
      ? Promise.resolve([] as Ranked[])
      : db.$queryRaw<Ranked[]>`
      SELECT r."id", ts_rank(cp_resource_search(r."title", r."author", r."domain", r."description", r."extractedText"), q)::float8 AS "rank"
      FROM "resource" r, to_tsquery('simple', ${tsq}) q
      WHERE r."userId" = ${userId}
        AND cp_resource_search(r."title", r."author", r."domain", r."description", r."extractedText") @@ q
      ORDER BY "rank" DESC, r."updatedAt" DESC, r."id" DESC
      LIMIT ${SEARCH_RESULTS_PER_GROUP}`,
    filtered
      ? Promise.resolve([] as Ranked[])
      : db.$queryRaw<Ranked[]>`
      SELECT t."id", ts_rank(cp_search_vector(t."name"), q)::float8 AS "rank"
      FROM "topic" t, to_tsquery('simple', ${tsq}) q
      WHERE t."userId" = ${userId} AND cp_search_vector(t."name") @@ q
      ORDER BY "rank" DESC, t."name" ASC, t."id" ASC
      LIMIT ${SEARCH_RESULTS_PER_GROUP}`,
  ]);

  const [entryRows, resourceRows, topicRows] = await Promise.all([
    entryIds.length
      ? db.learningActivity.findMany({
          where: { AND: [timelineWhere(userId, filter, opts.timeZone), { id: { in: entryIds.map((e) => e.id) } }] },
          include: { ...listInclude, topics: { ...listInclude.topics, where: { userId } } },
        })
      : [],
    resourceIds.length
      ? db.resource.findMany({ where: { userId, id: { in: resourceIds.map((r) => r.id) } }, include: { file: { select: fileSelect } } })
      : [],
    topicIds.length
      ? db.topic.findMany({
          where: { userId, id: { in: topicIds.map((t) => t.id) } },
          select: { id: true, name: true, understanding: true, parent: { select: { name: true } }, learningSpace: { select: { title: true } }, course: { select: { title: true, code: true } } },
        })
      : [],
  ]);

  const inRankOrder = <T extends { id: string }>(rows: T[], ranked: Ranked[]) => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ranked.map((r) => byId.get(r.id)).filter((r): r is T => !!r);
  };

  const entries = inRankOrder(entryRows, entryIds).map((a) => ({
    activity: a,
    matches: matchedFields(
      (Object.keys(ENTRY_FIELD_LABELS) as (keyof typeof ENTRY_FIELD_LABELS)[]).map((k) => [k, a[k]]),
      terms,
    ),
  }));
  return {
    terms,
    filtered,
    entryCount: entries.length,
    entries: entries.slice(0, SEARCH_RESULTS_PER_GROUP),
    resources: inRankOrder(resourceRows, resourceIds).map((r) => ({
      resource: r,
      matches: matchedFields(
        (Object.keys(RESOURCE_FIELD_LABELS) as (keyof typeof RESOURCE_FIELD_LABELS)[]).map((k) => [k, r[k]]),
        terms,
      ),
    })),
    topics: inRankOrder(topicRows, topicIds),
  };
}
