import "server-only";
import type { Understanding } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { listInclude } from "./service";

// Open questions, "Needs practice" and Continue (Phase 4, H6). Everything is
// computed from the student's own records; nothing is inferred by AI and no
// understanding level is ever changed here. Every query filters by `userId`.

export const QUESTIONS_PAGE_SIZE = 50;
/** A topic still "Studying" with no Practiced entry for this many days needs practice. */
export const PRACTICE_AFTER_DAYS = 14;

const DAY = 86_400_000;

/** Marks an entry's question resolved. Only entries with "What confused me" have one. */
export async function resolveQuestion(userId: string, id: string, answer: string | null, now: Date = new Date()) {
  const { count } = await db.learningActivity.updateMany({
    where: { id, userId, confusedBy: { not: null } },
    data: { questionResolvedAt: now, questionAnswer: answer },
  });
  return count === 1;
}

/** Opens a resolved question again. The answer is cleared with it (it was for the closed question). */
export async function reopenQuestion(userId: string, id: string) {
  const { count } = await db.learningActivity.updateMany({
    where: { id, userId, questionResolvedAt: { not: null } },
    data: { questionResolvedAt: null, questionAnswer: null },
  });
  return count === 1;
}

/** Entries with a question: open ones newest first, resolved ones most recently resolved first. */
export async function listQuestions(userId: string, status: "open" | "resolved", take = QUESTIONS_PAGE_SIZE) {
  const where = { userId, confusedBy: { not: null }, questionResolvedAt: status === "open" ? null : { not: null } };
  const [items, counts] = await Promise.all([
    db.learningActivity.findMany({
      where,
      orderBy: status === "open" ? [{ occurredAt: "desc" }, { id: "desc" }] : [{ questionResolvedAt: "desc" }, { id: "desc" }],
      take,
      include: { ...listInclude, topics: { ...listInclude.topics, where: { userId } } },
    }),
    questionCounts(userId),
  ]);
  return { items, counts };
}

export async function questionCounts(userId: string) {
  const [open, resolved] = await Promise.all([
    db.learningActivity.count({ where: { userId, confusedBy: { not: null }, questionResolvedAt: null } }),
    db.learningActivity.count({ where: { userId, confusedBy: { not: null }, questionResolvedAt: { not: null } } }),
  ]);
  return { open, resolved };
}

export type PracticeReason = "needs-review" | "not-practiced";

/**
 * Topics that need practice, from the student's own data only:
 * - marked "Needs review", or
 * - "Studying" for at least 14 days with no Practiced entry about the topic in
 *   the last 14 days.
 * Topics in archived spaces or dropped courses are left out. Each comes with
 * the date of its last Practiced entry, if any.
 */
export async function needsPractice(userId: string, now: Date = new Date(), take = 20) {
  const since = new Date(now.getTime() - PRACTICE_AFTER_DAYS * DAY);
  const practicedRecently = { activityLinks: { some: { userId, activity: { userId, type: "PRACTICED" as const, occurredAt: { gte: since } } } } };
  const topics = await db.topic.findMany({
    where: {
      userId,
      AND: [
        { OR: [{ learningSpace: { userId, archivedAt: null } }, { course: { userId, status: { not: "DROPPED" } } }] },
        {
          OR: [
            { understanding: "NEEDS_REVIEW" },
            { understanding: "STUDYING", understandingUpdatedAt: { lte: since }, NOT: practicedRecently },
          ],
        },
      ],
    },
    orderBy: [{ understandingUpdatedAt: "asc" }, { id: "asc" }],
    take,
    select: {
      id: true,
      name: true,
      understanding: true,
      understandingUpdatedAt: true,
      parent: { select: { name: true } },
      learningSpace: { select: { id: true, title: true } },
      course: { select: { id: true, title: true, code: true } },
      activityLinks: {
        where: { userId, activity: { userId, type: "PRACTICED" } },
        orderBy: { activity: { occurredAt: "desc" } },
        take: 1,
        select: { activity: { select: { occurredAt: true, hasTime: true } } },
      },
    },
  });
  // "Needs review" first: the student said so themselves.
  const reason = (u: Understanding): PracticeReason => (u === "NEEDS_REVIEW" ? "needs-review" : "not-practiced");
  return topics
    .map((t) => ({ ...t, reason: reason(t.understanding), lastPracticed: t.activityLinks[0]?.activity ?? null }))
    .sort((a, b) => (a.reason === b.reason ? 0 : a.reason === "needs-review" ? -1 : 1));
}

/**
 * The dashboard's "Continue learning": recent entries with next steps that no
 * later entry has continued yet, newest first.
 */
export async function continueLearning(userId: string, take = 3) {
  return db.learningActivity.findMany({
    where: { userId, nextSteps: { not: null }, continuedBy: { none: { userId } } },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, title: true, type: true, occurredAt: true, hasTime: true, nextSteps: true },
  });
}

/** What "Continue" on an entry pre-fills: its course, space, topics and Library entries, and shows: its next steps. */
export async function continuation(userId: string, id: string) {
  return db.learningActivity.findFirst({
    where: { id, userId },
    select: {
      id: true,
      title: true,
      nextSteps: true,
      courseId: true,
      learningSpaceId: true,
      topics: { where: { userId }, orderBy: { createdAt: "asc" }, select: { topicId: true } },
      resources: {
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { resource: { select: { id: true, type: true, title: true, url: true, domain: true, author: true, file: { select: { mimeType: true, sizeBytes: true } } } } },
      },
    },
  });
}
