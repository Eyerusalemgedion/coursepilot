import "server-only";
import type { Prisma, Understanding } from "@/generated/prisma/client";
import { changeUnderstanding } from "@/modules/learning/topics";
import { fileSelect } from "@/modules/library/service";
import { db } from "@/server/db";
import type { ActivityInput } from "./schema";

// Learning Journal (Phase 4, H1; ADR-039). Ownership: every query filters by
// `userId`; writes use `{ id, userId }`. The course, space, topics and Library
// entries an entry links to are each checked to be the student's own in the
// same transaction as the write, so one wrong ID saves nothing.

export type ActivityWriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "target-not-found" };

class TargetNotFound extends Error {}

/** Checks every linked ID is the user's. Returns the linked topics with their current level. */
async function checkTargets(tx: Prisma.TransactionClient, userId: string, input: ActivityInput) {
  if (input.courseId && (await tx.course.count({ where: { id: input.courseId, userId } })) !== 1) throw new TargetNotFound();
  if (input.learningSpaceId && (await tx.learningSpace.count({ where: { id: input.learningSpaceId, userId } })) !== 1) throw new TargetNotFound();
  const topics = await tx.topic.findMany({ where: { id: { in: input.topicIds }, userId }, select: { id: true, understanding: true } });
  if (topics.length !== input.topicIds.length) throw new TargetNotFound();
  if ((await tx.resource.count({ where: { id: { in: input.resourceIds }, userId } })) !== input.resourceIds.length) throw new TargetNotFound();
  return topics;
}

function activityData(input: ActivityInput) {
  return {
    type: input.type,
    title: input.title,
    description: input.description,
    occurredAt: input.occurredAt,
    hasTime: input.hasTime,
    durationMinutes: input.durationMinutes,
    courseId: input.courseId,
    learningSpaceId: input.learningSpaceId,
    learned: input.learned,
    practiced: input.practiced,
    confusedBy: input.confusedBy,
    nextSteps: input.nextSteps,
  };
}

/** Sets the entry's topic and resource links to exactly the given lists. */
async function syncLinks(tx: Prisma.TransactionClient, userId: string, activityId: string, input: ActivityInput) {
  await tx.activityTopic.deleteMany({ where: { activityId, userId, topicId: { notIn: input.topicIds } } });
  await tx.activityResource.deleteMany({ where: { activityId, userId, resourceId: { notIn: input.resourceIds } } });
  await tx.activityTopic.createMany({ data: input.topicIds.map((topicId) => ({ userId, activityId, topicId })), skipDuplicates: true });
  await tx.activityResource.createMany({ data: input.resourceIds.map((resourceId) => ({ userId, activityId, resourceId })), skipDuplicates: true });
}

/** Applies the levels the student picked for linked topics, each logged with this entry. */
async function applyUnderstanding(tx: Prisma.TransactionClient, userId: string, activityId: string, topics: { id: string; understanding: Understanding }[], input: ActivityInput, now: Date) {
  for (const topic of topics) {
    const level = input.understanding.get(topic.id);
    if (level) await changeUnderstanding(tx, userId, topic, level, now, activityId);
  }
}

function handle(error: unknown): ActivityWriteResult {
  if (error instanceof TargetNotFound) return { ok: false, reason: "target-not-found" };
  throw error;
}

export async function createActivity(userId: string, input: ActivityInput, now: Date = new Date()): Promise<ActivityWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const topics = await checkTargets(tx, userId, input);
      const row = await tx.learningActivity.create({ data: { userId, ...activityData(input) }, select: { id: true } });
      await syncLinks(tx, userId, row.id, input);
      await applyUnderstanding(tx, userId, row.id, topics, input, now);
      return { ok: true as const, id: row.id };
    });
  } catch (error) {
    return handle(error);
  }
}

export async function updateActivity(userId: string, id: string, input: ActivityInput, now: Date = new Date()): Promise<ActivityWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.learningActivity.findFirst({ where: { id, userId }, select: { id: true } });
      if (!existing) return { ok: false as const, reason: "not-found" as const };
      const topics = await checkTargets(tx, userId, input);
      await tx.learningActivity.updateMany({ where: { id: existing.id, userId }, data: activityData(input) });
      await syncLinks(tx, userId, existing.id, input);
      await applyUnderstanding(tx, userId, existing.id, topics, input, now);
      return { ok: true as const, id: existing.id };
    });
  } catch (error) {
    return handle(error);
  }
}

/**
 * Deletes the entry and its links. Topics, resources, courses and spaces stay,
 * and so do topic levels set from it: their log rows keep the change, without
 * the link to the entry.
 */
export async function deleteActivity(userId: string, id: string) {
  const { count } = await db.learningActivity.deleteMany({ where: { id, userId } });
  return count === 1;
}

const topicSelect = {
  id: true,
  name: true,
  understanding: true,
  parent: { select: { name: true } },
  learningSpace: { select: { id: true, title: true } },
  course: { select: { id: true, title: true, code: true } },
} satisfies Prisma.TopicSelect;

export async function getActivity(userId: string, id: string) {
  return db.learningActivity.findFirst({
    where: { id, userId },
    include: {
      course: { select: { id: true, title: true, code: true } },
      learningSpace: { select: { id: true, title: true, icon: true, color: true } },
      topics: { where: { userId }, orderBy: { createdAt: "asc" }, select: { topic: { select: topicSelect } } },
      resources: {
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { resource: { select: { id: true, type: true, title: true, domain: true, author: true, file: { select: fileSelect } } } },
      },
      understandingChanges: { where: { userId }, orderBy: { changedAt: "asc" }, select: { id: true, from: true, to: true, topic: { select: { id: true, name: true } } } },
    },
  });
}

export const JOURNAL_PAGE_SIZE = 20;

/** Newest first, one page at a time. `cursor` is the last entry ID of the previous page. */
export async function listActivities(userId: string, cursor?: string) {
  const rows = await db.learningActivity.findMany({
    where: { userId },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: JOURNAL_PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      course: { select: { id: true, title: true, code: true } },
      learningSpace: { select: { id: true, title: true, icon: true, color: true } },
      topics: { where: { userId }, orderBy: { createdAt: "asc" }, select: { topic: { select: { id: true, name: true } } } },
      _count: { select: { resources: true } },
    },
  });
  const more = rows.length > JOURNAL_PAGE_SIZE;
  const items = more ? rows.slice(0, JOURNAL_PAGE_SIZE) : rows;
  return { items, nextCursor: more ? items[items.length - 1].id : null };
}

/** Whether a cursor from the URL is one of the user's entries (a stranger's ID would leak ordering). */
export async function isOwnActivity(userId: string, id: string) {
  return (await db.learningActivity.count({ where: { id, userId } })) === 1;
}

/**
 * Everything the entry form can link to. Archived spaces are left out unless
 * the entry being edited already uses them, so editing never drops a link.
 */
export async function listJournalOptions(userId: string, keep: { learningSpaceId?: string | null } = {}) {
  const topicSelectForPicker = { id: true, name: true, parentId: true, understanding: true } satisfies Prisma.TopicSelect;
  const topicOrder = [{ parentId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }] satisfies Prisma.TopicOrderByWithRelationInput[];
  const [spaces, courses, resources] = await Promise.all([
    db.learningSpace.findMany({
      where: { userId, OR: [{ archivedAt: null }, ...(keep.learningSpaceId ? [{ id: keep.learningSpaceId }] : [])] },
      orderBy: { title: "asc" },
      select: { id: true, title: true, topics: { where: { userId }, orderBy: topicOrder, select: topicSelectForPicker } },
    }),
    db.course.findMany({
      where: { userId },
      orderBy: { title: "asc" },
      select: { id: true, title: true, code: true, status: true, topics: { where: { userId }, orderBy: topicOrder, select: topicSelectForPicker } },
    }),
    db.resource.findMany({ where: { userId }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], select: { id: true, title: true, type: true } }),
  ]);
  return { spaces, courses, resources };
}

/** Where a topic lives, to fill in "Record learning" opened from that topic. Null if it isn't the user's. */
export async function topicContext(userId: string, topicId: string) {
  return db.topic.findFirst({ where: { id: topicId, userId }, select: { id: true, courseId: true, learningSpaceId: true } });
}
