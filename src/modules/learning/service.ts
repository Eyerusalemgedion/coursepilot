import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { GoalStatus } from "@/generated/prisma/client";
import { db } from "@/server/db";
import type { GoalInput, SpaceInput } from "./schema";

// Learning Spaces and goals (Phase 3, L1). Same ownership rules as the rest of
// the app: every read filters by `userId`, every write uses `{ id, userId }`,
// and a goal can only be added to a space the same user owns. IDs from the
// browser are never trusted on their own.

export type SpaceWriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "duplicate-title" };
export type GoalWriteResult = { ok: true; id: string; spaceId: string } | { ok: false; reason: "not-found" };

type GoalRow = { id: string; title: string; status: GoalStatus; targetDate: Date | null; completedAt: Date | null; createdAt: Date };

const STATUS_ORDER: Record<GoalStatus, number> = { OPEN: 0, DONE: 1, DROPPED: 2 };

/**
 * Open goals first (soonest target date first, undated after), then done goals
 * (most recently finished first), then dropped ones.
 */
export function sortGoals<T extends GoalRow>(goals: T[]): T[] {
  return [...goals].sort((a, b) => {
    if (a.status !== b.status) return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (a.status === "OPEN") {
      const at = a.targetDate?.getTime() ?? Infinity;
      const bt = b.targetDate?.getTime() ?? Infinity;
      if (at !== bt) return at - bt;
      return a.createdAt.getTime() - b.createdAt.getTime();
    }
    if (a.status === "DONE") return (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0);
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}

/** Counts used on space cards: dropped goals don't count toward progress. */
export function goalProgress(goals: Pick<GoalRow, "status">[]) {
  const done = goals.filter((g) => g.status === "DONE").length;
  const open = goals.filter((g) => g.status === "OPEN").length;
  return { done, open, total: done + open };
}

const goalSelect = { id: true, title: true, status: true, targetDate: true, completedAt: true, createdAt: true } satisfies Prisma.LearningGoalSelect;

/** The student's spaces, active ones by default, with goal progress and the next dated goal. */
export async function listSpaces(userId: string, { archived = false }: { archived?: boolean } = {}) {
  const rows = await db.learningSpace.findMany({
    where: { userId, archivedAt: archived ? { not: null } : null },
    orderBy: archived ? { archivedAt: "desc" } : [{ updatedAt: "desc" }],
    include: { goals: { select: goalSelect }, topics: { where: { userId }, select: { understanding: true } } },
  });
  return rows.map(({ goals, topics, ...space }) => {
    const sorted = sortGoals(goals);
    return {
      ...space,
      progress: goalProgress(goals),
      nextGoal: sorted.find((g) => g.status === "OPEN" && g.targetDate) ?? null,
      topicCount: topics.length,
      needsReview: topics.filter((t) => t.understanding === "NEEDS_REVIEW").length,
    };
  });
}

export async function countArchivedSpaces(userId: string) {
  return db.learningSpace.count({ where: { userId, archivedAt: { not: null } } });
}

export async function getSpace(userId: string, id: string) {
  const space = await db.learningSpace.findFirst({ where: { id, userId }, include: { goals: { select: goalSelect } } });
  if (!space) return null;
  return { ...space, goals: sortGoals(space.goals), progress: goalProgress(space.goals) };
}

async function titleTaken(userId: string, title: string, exceptId?: string) {
  const clash = await db.learningSpace.findFirst({
    where: { userId, title: { equals: title, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return clash !== null;
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createSpace(userId: string, input: SpaceInput): Promise<SpaceWriteResult> {
  if (await titleTaken(userId, input.title)) return { ok: false, reason: "duplicate-title" };
  try {
    const row = await db.learningSpace.create({ data: { ...input, userId }, select: { id: true } });
    return { ok: true, id: row.id };
  } catch (error) {
    // Two saves at the same moment: the database's unique index is the backstop.
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-title" };
    throw error;
  }
}

export async function updateSpace(userId: string, id: string, input: SpaceInput): Promise<SpaceWriteResult> {
  if (await titleTaken(userId, input.title, id)) return { ok: false, reason: "duplicate-title" };
  try {
    const { count } = await db.learningSpace.updateMany({ where: { id, userId }, data: input });
    return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate-title" };
    throw error;
  }
}

/** Archive or restore. Archiving keeps every goal; it only hides the space from the main list. */
export async function setSpaceArchived(userId: string, id: string, archived: boolean, now: Date = new Date()) {
  const { count } = await db.learningSpace.updateMany({ where: { id, userId }, data: { archivedAt: archived ? now : null } });
  return count === 1;
}

/** Deletes the space with its goals and topics (database cascade). Returns false if it isn't the user's. */
export async function deleteSpace(userId: string, id: string) {
  const { count } = await db.learningSpace.deleteMany({ where: { id, userId } });
  return count === 1;
}

export async function addGoal(userId: string, spaceId: string, input: GoalInput): Promise<GoalWriteResult> {
  // Checked and created in one transaction so the space can't change owner in between.
  return db.$transaction(async (tx) => {
    const space = await tx.learningSpace.findFirst({ where: { id: spaceId, userId }, select: { id: true } });
    if (!space) return { ok: false as const, reason: "not-found" as const };
    const goal = await tx.learningGoal.create({ data: { ...input, userId, learningSpaceId: space.id }, select: { id: true } });
    await tx.learningSpace.update({ where: { id: space.id }, data: { updatedAt: new Date() } });
    return { ok: true as const, id: goal.id, spaceId: space.id };
  });
}

async function goalSpaceId(userId: string, goalId: string) {
  return (await db.learningGoal.findFirst({ where: { id: goalId, userId }, select: { learningSpaceId: true } }))?.learningSpaceId ?? null;
}

export async function updateGoal(userId: string, goalId: string, input: GoalInput): Promise<GoalWriteResult> {
  const spaceId = await goalSpaceId(userId, goalId);
  if (!spaceId) return { ok: false, reason: "not-found" };
  const { count } = await db.learningGoal.updateMany({ where: { id: goalId, userId }, data: input });
  return count === 1 ? { ok: true, id: goalId, spaceId } : { ok: false, reason: "not-found" };
}

/** Mark done, reopen or drop. `completedAt` follows the status (also enforced by a database CHECK). */
export async function setGoalStatus(userId: string, goalId: string, status: GoalStatus, now: Date = new Date()): Promise<GoalWriteResult> {
  const spaceId = await goalSpaceId(userId, goalId);
  if (!spaceId) return { ok: false, reason: "not-found" };
  // Marking an already-done goal done again keeps its original completion time.
  await db.learningGoal.updateMany({
    where: { id: goalId, userId, ...(status === "DONE" ? { status: { not: "DONE" } } : {}) },
    data: { status, completedAt: status === "DONE" ? now : null },
  });
  return { ok: true, id: goalId, spaceId };
}

export async function deleteGoal(userId: string, goalId: string): Promise<GoalWriteResult> {
  const spaceId = await goalSpaceId(userId, goalId);
  if (!spaceId) return { ok: false, reason: "not-found" };
  const { count } = await db.learningGoal.deleteMany({ where: { id: goalId, userId } });
  return count === 1 ? { ok: true, id: goalId, spaceId } : { ok: false, reason: "not-found" };
}

/** For the dashboard: up to `take` active spaces, most recently changed first. */
export async function dashboardSpaces(userId: string, take = 3) {
  const [spaces, total] = await Promise.all([
    listSpaces(userId).then((s) => s.slice(0, take)),
    db.learningSpace.count({ where: { userId, archivedAt: null } }),
  ]);
  return { spaces, total };
}
