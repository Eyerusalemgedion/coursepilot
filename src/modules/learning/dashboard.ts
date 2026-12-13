import "server-only";
import { db } from "@/server/db";

// Dashboard cards for personal learning (Phase 3, L6). Read-only; every query
// filters by `userId`. Archived spaces are left out, like on /learn.

/** How far ahead "due soon" looks, in days. Overdue goals are always included. */
export const GOALS_DUE_SOON_DAYS = 14;

/** Open goals with a target date that is past or within the next two weeks, soonest first. */
export async function goalsDueSoon(userId: string, today: Date, take = 5) {
  const until = new Date(today.getTime() + GOALS_DUE_SOON_DAYS * 86_400_000);
  const where = { userId, status: "OPEN" as const, targetDate: { lte: until }, learningSpace: { userId, archivedAt: null } };
  const [goals, total] = await Promise.all([
    db.learningGoal.findMany({
      where,
      orderBy: [{ targetDate: "asc" }, { createdAt: "asc" }],
      take,
      select: { id: true, title: true, targetDate: true, learningSpace: { select: { id: true, title: true, icon: true, color: true } } },
    }),
    db.learningGoal.count({ where }),
  ]);
  return { goals, total };
}

/**
 * Topics the student marked "Needs review", most recently marked first, with
 * where they live. Only the student sets understanding, so
 * this list is exactly what they said, never a guess.
 */
export async function topicsToReview(userId: string, take = 5) {
  const where = {
    userId,
    understanding: "NEEDS_REVIEW" as const,
    OR: [{ learningSpace: { userId, archivedAt: null } }, { course: { userId } }],
  };
  const [topics, total, levels] = await Promise.all([
    db.topic.findMany({
      where,
      orderBy: [{ understandingUpdatedAt: "desc" }, { createdAt: "desc" }],
      take,
      select: {
        id: true,
        name: true,
        parent: { select: { name: true } },
        learningSpace: { select: { id: true, title: true } },
        course: { select: { id: true, title: true, code: true } },
      },
    }),
    db.topic.count({ where }),
    db.topic.groupBy({ by: ["understanding"], where: { userId }, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(levels.map((l) => [l.understanding, l._count._all]));
  return { topics, total, counts: counts as Partial<Record<(typeof levels)[number]["understanding"], number>> };
}

/** The most recently saved Library entries. */
export async function recentResources(userId: string, take = 5) {
  const [resources, total] = await Promise.all([
    db.resource.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take,
      select: { id: true, type: true, title: true, domain: true, author: true, createdAt: true, file: { select: { mimeType: true, sizeBytes: true } } },
    }),
    db.resource.count({ where: { userId } }),
  ]);
  return { resources, total };
}
