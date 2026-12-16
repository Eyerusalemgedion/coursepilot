import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { Origin, Understanding } from "@/generated/prisma/client";
import { db } from "@/server/db";
import type { TopicInput } from "./schema";

// Topic outlines (Phase 3). A topic belongs to one Learning Space (L2) or one
// course (L3). Ownership: every query filters by `userId`; a topic is only
// created in a space or course the user owns, and a parent must be the same
// user's top-level topic in the same place. Only the student changes
// `understanding`; nothing else in the app writes it. Every level a topic has
// is logged in `TopicUnderstandingChange` (H1, ADR-039): a first row when the
// topic is created, then one per change, from the outline or a journal entry.

/** Where an outline lives. */
export type TopicScope = { kind: "space"; id: string } | { kind: "course"; id: string };

export type TopicWriteResult =
  | { ok: true; id: string; scope: TopicScope }
  | { ok: false; reason: "not-found" | "parent-not-found" | "duplicate-name" };

/** The page that shows a scope's outline. */
export function scopePath(scope: TopicScope) {
  return scope.kind === "space" ? `/learn/${scope.id}` : `/academic/courses/${scope.id}`;
}

function scopeWhere(scope: TopicScope) {
  return scope.kind === "space" ? { learningSpaceId: scope.id, courseId: null } : { courseId: scope.id, learningSpaceId: null };
}

function scopeOf(topic: { learningSpaceId: string | null; courseId: string | null }): TopicScope | null {
  if (topic.learningSpaceId) return { kind: "space", id: topic.learningSpaceId };
  if (topic.courseId) return { kind: "course", id: topic.courseId };
  return null;
}

/** Confirms the space or course is the user's; returns the scope from the database, not the input. */
async function ownScope(tx: Prisma.TransactionClient, userId: string, scope: TopicScope): Promise<TopicScope | null> {
  if (scope.kind === "space") {
    const space = await tx.learningSpace.findFirst({ where: { id: scope.id, userId }, select: { id: true } });
    return space ? { kind: "space", id: space.id } : null;
  }
  const course = await tx.course.findFirst({ where: { id: scope.id, userId }, select: { id: true } });
  return course ? { kind: "course", id: course.id } : null;
}

const topicSelect = { id: true, name: true, understanding: true, understandingUpdatedAt: true, createdAt: true, origin: true } satisfies Prisma.TopicSelect;

/** An outline: top-level topics (oldest first), each with its subtopics. */
export async function listTopics(userId: string, scope: TopicScope) {
  return db.topic.findMany({
    where: { userId, ...scopeWhere(scope), parentId: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { ...topicSelect, children: { where: { userId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: topicSelect } },
  });
}

/** How many topics there are at each level; used for the summary on space pages. */
export function understandingCounts(topics: { understanding: Understanding }[]) {
  const counts: Record<Understanding, number> = { ENCOUNTERED: 0, STUDYING: 0, PRACTICED: 0, DEMONSTRATED: 0, NEEDS_REVIEW: 0 };
  for (const t of topics) counts[t.understanding]++;
  return counts;
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function siblingNameTaken(tx: Prisma.TransactionClient, userId: string, scope: TopicScope, parentId: string | null, name: string, exceptId?: string) {
  const clash = await tx.topic.findFirst({
    where: { userId, ...scopeWhere(scope), parentId, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return clash !== null;
}

/** `origin: "AI"` only from an accepted AI suggestion (ADR-044); the topic then shows the AI badge. */
export async function addTopic(userId: string, requested: TopicScope, input: TopicInput, opts: { origin?: Origin } = {}): Promise<TopicWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const scope = await ownScope(tx, userId, requested);
      if (!scope) return { ok: false as const, reason: "not-found" as const };
      if (input.parentId) {
        // One level of subtopics: the parent must itself be top-level, in the same place.
        const parent = await tx.topic.findFirst({ where: { id: input.parentId, userId, ...scopeWhere(scope), parentId: null }, select: { id: true } });
        if (!parent) return { ok: false as const, reason: "parent-not-found" as const };
      }
      if (await siblingNameTaken(tx, userId, scope, input.parentId, input.name)) return { ok: false as const, reason: "duplicate-name" as const };
      const owner = scope.kind === "space" ? { learningSpaceId: scope.id } : { courseId: scope.id };
      const topic = await tx.topic.create({ data: { userId, ...owner, parentId: input.parentId, name: input.name, origin: opts.origin ?? "USER" }, select: { id: true, understanding: true, understandingUpdatedAt: true } });
      await tx.topicUnderstandingChange.create({ data: { userId, topicId: topic.id, from: null, to: topic.understanding, changedAt: topic.understandingUpdatedAt } });
      if (scope.kind === "space") await tx.learningSpace.update({ where: { id: scope.id }, data: { updatedAt: new Date() } });
      return { ok: true as const, id: topic.id, scope };
    });
  } catch (error) {
    // Two saves at once: the unique index on lower(name) is the backstop.
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-name" };
    throw error;
  }
}

async function ownTopic(tx: Prisma.TransactionClient, userId: string, topicId: string) {
  const topic = await tx.topic.findFirst({ where: { id: topicId, userId }, select: { id: true, learningSpaceId: true, courseId: true, parentId: true, understanding: true } });
  const scope = topic ? scopeOf(topic) : null;
  return topic && scope ? { ...topic, scope } : null;
}

export async function renameTopic(userId: string, topicId: string, name: string): Promise<TopicWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const topic = await ownTopic(tx, userId, topicId);
      if (!topic) return { ok: false as const, reason: "not-found" as const };
      if (await siblingNameTaken(tx, userId, topic.scope, topic.parentId, name, topic.id)) return { ok: false as const, reason: "duplicate-name" as const };
      // Renaming makes it the student's own wording, so an AI-suggested topic loses its AI label (A4).
      await tx.topic.updateMany({ where: { id: topic.id, userId }, data: { name, origin: "USER" } });
      return { ok: true as const, id: topic.id, scope: topic.scope };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-name" };
    throw error;
  }
}

/**
 * Moves a topic the caller has already checked is the user's to `level` and
 * logs the change. Nothing happens when the level is the same. Call inside a
 * transaction so the level and its log row are written together.
 */
export async function changeUnderstanding(
  tx: Prisma.TransactionClient,
  userId: string,
  topic: { id: string; understanding: Understanding },
  level: Understanding,
  now: Date,
  activityId: string | null = null,
) {
  if (topic.understanding === level) return false;
  await tx.topic.updateMany({ where: { id: topic.id, userId }, data: { understanding: level, understandingUpdatedAt: now } });
  await tx.topicUnderstandingChange.create({ data: { userId, topicId: topic.id, from: topic.understanding, to: level, activityId, changedAt: now } });
  return true;
}

/** The student's own judgement. `understandingUpdatedAt` moves (and a log row is added) only when the level actually changes. */
export async function setUnderstanding(userId: string, topicId: string, level: Understanding, now: Date = new Date()): Promise<TopicWriteResult> {
  return db.$transaction(async (tx) => {
    const topic = await ownTopic(tx, userId, topicId);
    if (!topic) return { ok: false as const, reason: "not-found" as const };
    await changeUnderstanding(tx, userId, topic, level, now);
    return { ok: true as const, id: topic.id, scope: topic.scope };
  });
}

/** A topic's understanding over time, oldest first (H1). Empty if the topic isn't the user's. */
export async function listUnderstandingChanges(userId: string, topicId: string) {
  return db.topicUnderstandingChange.findMany({
    where: { userId, topicId },
    orderBy: [{ changedAt: "asc" }, { id: "asc" }],
    select: { id: true, from: true, to: true, changedAt: true, activity: { select: { id: true, title: true } } },
  });
}

/** Deletes the topic and its subtopics (database cascade). */
export async function deleteTopic(userId: string, topicId: string): Promise<TopicWriteResult> {
  const topic = await ownTopic(db, userId, topicId);
  if (!topic) return { ok: false, reason: "not-found" };
  const { count } = await db.topic.deleteMany({ where: { id: topic.id, userId } });
  return count === 1 ? { ok: true, id: topic.id, scope: topic.scope } : { ok: false, reason: "not-found" };
}
