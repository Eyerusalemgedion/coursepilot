import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { Understanding } from "@/generated/prisma/client";
import { db } from "@/server/db";
import type { TopicInput } from "./schema";

// Topics inside a Learning Space (Phase 3, L2). Ownership: every query filters
// by `userId`; a topic is only created in a space the user owns, and a parent
// must be the same user's top-level topic in the same space. Only the student
// changes `understanding`; nothing else in the app writes it.

export type TopicWriteResult =
  | { ok: true; id: string; spaceId: string }
  | { ok: false; reason: "not-found" | "parent-not-found" | "duplicate-name" };

const topicSelect = { id: true, name: true, understanding: true, understandingUpdatedAt: true, createdAt: true } satisfies Prisma.TopicSelect;

/** The space's outline: top-level topics (oldest first), each with its subtopics. */
export async function listTopics(userId: string, spaceId: string) {
  return db.topic.findMany({
    where: { userId, learningSpaceId: spaceId, parentId: null },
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

async function siblingNameTaken(tx: Prisma.TransactionClient, userId: string, spaceId: string, parentId: string | null, name: string, exceptId?: string) {
  const clash = await tx.topic.findFirst({
    where: { userId, learningSpaceId: spaceId, parentId, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return clash !== null;
}

export async function addTopic(userId: string, spaceId: string, input: TopicInput): Promise<TopicWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const space = await tx.learningSpace.findFirst({ where: { id: spaceId, userId }, select: { id: true } });
      if (!space) return { ok: false as const, reason: "not-found" as const };
      if (input.parentId) {
        // One level of subtopics: the parent must itself be top-level.
        const parent = await tx.topic.findFirst({ where: { id: input.parentId, userId, learningSpaceId: space.id, parentId: null }, select: { id: true } });
        if (!parent) return { ok: false as const, reason: "parent-not-found" as const };
      }
      if (await siblingNameTaken(tx, userId, space.id, input.parentId, input.name)) return { ok: false as const, reason: "duplicate-name" as const };
      const topic = await tx.topic.create({ data: { userId, learningSpaceId: space.id, parentId: input.parentId, name: input.name }, select: { id: true } });
      await tx.learningSpace.update({ where: { id: space.id }, data: { updatedAt: new Date() } });
      return { ok: true as const, id: topic.id, spaceId: space.id };
    });
  } catch (error) {
    // Two saves at once: the unique index on lower(name) is the backstop.
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-name" };
    throw error;
  }
}

async function ownTopic(tx: Prisma.TransactionClient, userId: string, topicId: string) {
  return tx.topic.findFirst({ where: { id: topicId, userId }, select: { id: true, learningSpaceId: true, parentId: true, understanding: true } });
}

export async function renameTopic(userId: string, topicId: string, name: string): Promise<TopicWriteResult> {
  try {
    return await db.$transaction(async (tx) => {
      const topic = await ownTopic(tx, userId, topicId);
      if (!topic?.learningSpaceId) return { ok: false as const, reason: "not-found" as const };
      if (await siblingNameTaken(tx, userId, topic.learningSpaceId, topic.parentId, name, topic.id)) return { ok: false as const, reason: "duplicate-name" as const };
      await tx.topic.updateMany({ where: { id: topic.id, userId }, data: { name } });
      return { ok: true as const, id: topic.id, spaceId: topic.learningSpaceId };
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-name" };
    throw error;
  }
}

/** The student's own judgement. `understandingUpdatedAt` moves only when the level actually changes. */
export async function setUnderstanding(userId: string, topicId: string, level: Understanding, now: Date = new Date()): Promise<TopicWriteResult> {
  const topic = await ownTopic(db, userId, topicId);
  if (!topic?.learningSpaceId) return { ok: false, reason: "not-found" };
  if (topic.understanding !== level) {
    await db.topic.updateMany({ where: { id: topic.id, userId }, data: { understanding: level, understandingUpdatedAt: now } });
  }
  return { ok: true, id: topic.id, spaceId: topic.learningSpaceId };
}

/** Deletes the topic and its subtopics (database cascade). */
export async function deleteTopic(userId: string, topicId: string): Promise<TopicWriteResult> {
  const topic = await ownTopic(db, userId, topicId);
  if (!topic?.learningSpaceId) return { ok: false, reason: "not-found" };
  const { count } = await db.topic.deleteMany({ where: { id: topic.id, userId } });
  return count === 1 ? { ok: true, id: topic.id, spaceId: topic.learningSpaceId } : { ok: false, reason: "not-found" };
}
