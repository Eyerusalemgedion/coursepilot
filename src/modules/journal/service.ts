import "server-only";
import type { Prisma, Understanding } from "@/generated/prisma/client";
import { changeUnderstanding } from "@/modules/learning/topics";
import { fileSelect } from "@/modules/library/service";
import { db } from "@/server/db";
import { parseDateOnly, toDateOnlyValue, zonedDateTimeToUtc } from "@/lib/dates";
import type { ActivityInput, JournalFilter } from "./schema";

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
  if (input.continuesId && (await tx.learningActivity.count({ where: { id: input.continuesId, userId } })) !== 1) throw new TargetNotFound();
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
      const row = await tx.learningActivity.create({ data: { userId, ...activityData(input), continuesId: input.continuesId }, select: { id: true } });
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
      // Which entry this one continues is set once, when it is created.
      const topics = await checkTargets(tx, userId, { ...input, continuesId: null });
      // Removing "What confused me" removes the question, so its resolution goes too (CHECK in the H6 migration).
      const question = input.confusedBy ? {} : { questionResolvedAt: null, questionAnswer: null };
      await tx.learningActivity.updateMany({ where: { id: existing.id, userId }, data: { ...activityData(input), ...question } });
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
/**
 * Adds one topic to an entry, without changing anything else (used by an
 * accepted suggestion, ADR-044). Both must be the user's. `created` is false
 * when the entry already had the topic.
 */
export async function addActivityTopic(userId: string, activityId: string, topicId: string) {
  return db.$transaction(async (tx) => {
    const [activity, topic] = await Promise.all([
      tx.learningActivity.count({ where: { id: activityId, userId } }),
      tx.topic.count({ where: { id: topicId, userId } }),
    ]);
    if (activity !== 1 || topic !== 1) return null;
    const existing = await tx.activityTopic.findFirst({ where: { activityId, topicId, userId }, select: { id: true } });
    if (existing) return { id: existing.id, created: false };
    const link = await tx.activityTopic.create({ data: { userId, activityId, topicId }, select: { id: true } });
    return { id: link.id, created: true };
  });
}

/** Removes one entry–topic link (Undo of an AI link). False if it isn't the user's or is already gone. */
export async function removeActivityTopic(userId: string, linkId: string) {
  const { count } = await db.activityTopic.deleteMany({ where: { id: linkId, userId } });
  return count === 1;
}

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
      continues: { select: { id: true, title: true, userId: true } },
      continuedBy: { where: { userId }, orderBy: [{ occurredAt: "asc" }, { id: "asc" }], select: { id: true, title: true } },
    },
  });
}

export const JOURNAL_PAGE_SIZE = 20;

export const listInclude = {
  course: { select: { id: true, title: true, code: true } },
  learningSpace: { select: { id: true, title: true, icon: true, color: true } },
  topics: { orderBy: { createdAt: "asc" }, select: { topic: { select: { id: true, name: true } } } },
  _count: { select: { resources: true } },
} satisfies Prisma.LearningActivityInclude;

/**
 * The timeline's WHERE clause (H2). Filters combine with AND. A course or
 * space matches entries linked to it directly or through one of its topics; a
 * topic matches entries about it or one of its subtopics. Dates are calendar
 * days in the student's zone, both ends included.
 */
export function timelineWhere(userId: string, filter: JournalFilter, timeZone: string): Prisma.LearningActivityWhereInput {
  const and: Prisma.LearningActivityWhereInput[] = [];
  if (filter.type) and.push({ type: filter.type });
  if (filter.course) and.push({ OR: [{ courseId: filter.course }, { topics: { some: { userId, topic: { courseId: filter.course, userId } } } }] });
  if (filter.space) and.push({ OR: [{ learningSpaceId: filter.space }, { topics: { some: { userId, topic: { learningSpaceId: filter.space, userId } } } }] });
  if (filter.topic) and.push({ topics: { some: { userId, topic: { userId, OR: [{ id: filter.topic }, { parentId: filter.topic }] } } } });
  const from = filter.from ? zonedDateTimeToUtc(`${filter.from}T00:00`, timeZone) : null;
  const to = filter.to ? zonedDateTimeToUtc(`${nextDay(filter.to)}T00:00`, timeZone) : null;
  if (from || to) and.push({ occurredAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } });
  return { userId, AND: and };
}

function nextDay(date: string) {
  const d = parseDateOnly(date)!;
  return toDateOnlyValue(new Date(d.getTime() + 86_400_000));
}

/**
 * Newest first, one page at a time. `after` is the last entry of the previous
 * page; paging uses its (occurredAt, id) so it works with any filter. A cursor
 * that isn't one of the user's entries returns null (the page shows a 404).
 */
export async function listActivities(userId: string, opts: { filter?: JournalFilter; timeZone?: string; after?: string; take?: number } = {}) {
  const take = opts.take ?? JOURNAL_PAGE_SIZE;
  const where = timelineWhere(userId, opts.filter ?? {}, opts.timeZone ?? "UTC");
  if (opts.after) {
    const cursor = await db.learningActivity.findFirst({ where: { id: opts.after, userId }, select: { id: true, occurredAt: true } });
    if (!cursor) return null;
    where.OR = [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }];
  }
  const rows = await db.learningActivity.findMany({
    where,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: take + 1,
    include: { ...listInclude, topics: { ...listInclude.topics, where: { userId } } },
  });
  const more = rows.length > take;
  const items = more ? rows.slice(0, take) : rows;
  return { items, nextCursor: more ? items[items.length - 1].id : null };
}

/** How many entries the student has at all (to tell "nothing yet" from "nothing matches"). */
export async function countActivities(userId: string) {
  return db.learningActivity.count({ where: { userId } });
}

/** Recent entries for a course or space page, or the dashboard. */
export async function recentActivities(userId: string, scope: { course?: string; space?: string } = {}, take = 5) {
  const page = await listActivities(userId, { filter: scope, take });
  return page!.items;
}

/** Journal entries that use a Library entry (shown on that entry's page, H4). Newest first. */
export async function entriesUsingResource(userId: string, resourceId: string, take = 20) {
  return db.learningActivity.findMany({
    where: { userId, resources: { some: { userId, resourceId } } },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take,
    include: { ...listInclude, topics: { ...listInclude.topics, where: { userId } } },
  });
}

/** The timeline's filter choices: the student's courses, spaces and topics. */
export async function listFilterOptions(userId: string) {
  const [courses, spaces, topics] = await Promise.all([
    db.course.findMany({ where: { userId }, orderBy: { title: "asc" }, select: { id: true, title: true, code: true } }),
    db.learningSpace.findMany({ where: { userId }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.topic.findMany({
      where: { userId },
      orderBy: [{ parentId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      select: { id: true, name: true, parentId: true, learningSpaceId: true, courseId: true },
    }),
  ]);
  return { courses, spaces, topics };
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
