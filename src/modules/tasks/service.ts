import "server-only";
import { db } from "@/server/db";
import type { TaskInput } from "./schema";

// Same ownership pattern as the other Academic Hub services (ADR-007).

async function courseBelongsToUser(userId: string, courseId: string | null) {
  if (courseId === null) return true;
  return (await db.course.count({ where: { id: courseId, userId } })) === 1;
}

const courseSelect = { select: { id: true, title: true, code: true } } as const;

/**
 * Open tasks: dated ones soonest first, then undated ones. Upcoming lists
 * (dashboard) pass `excludeDroppedCourses`; the Tasks page shows everything.
 */
export async function listOpenTasks(userId: string, options: { limit?: number; excludeDroppedCourses?: boolean } = {}) {
  return db.task.findMany({
    where: {
      userId,
      completedAt: null,
      ...(options.excludeDroppedCourses ? { OR: [{ courseId: null }, { course: { status: { not: "DROPPED" } } }] } : {}),
    },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: options.limit,
    include: { course: courseSelect },
  });
}

/** Most recently completed first. */
export async function listCompletedTasks(userId: string, options: { limit?: number } = {}) {
  return db.task.findMany({
    where: { userId, completedAt: { not: null } },
    orderBy: { completedAt: "desc" },
    take: options.limit,
    include: { course: courseSelect },
  });
}

export async function getTask(userId: string, id: string) {
  return db.task.findFirst({ where: { id, userId }, include: { course: courseSelect } });
}

export type TaskWriteResult<T = undefined> = { ok: true; data: T } | { ok: false; reason: "not-found" | "course-not-found" };

export async function createTask(userId: string, input: TaskInput): Promise<TaskWriteResult<{ id: string }>> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const task = await db.task.create({ data: { ...input, userId } });
  return { ok: true, data: { id: task.id } };
}

export async function updateTask(userId: string, id: string, input: TaskInput): Promise<TaskWriteResult> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const { count } = await db.task.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, data: undefined } : { ok: false, reason: "not-found" };
}

export async function setTaskDone(userId: string, id: string, done: boolean, now = new Date()): Promise<boolean> {
  const { count } = await db.task.updateMany({ where: { id, userId }, data: { completedAt: done ? now : null } });
  return count === 1;
}

export async function deleteTask(userId: string, id: string): Promise<boolean> {
  const { count } = await db.task.deleteMany({ where: { id, userId } });
  return count === 1;
}
