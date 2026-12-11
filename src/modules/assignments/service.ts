import "server-only";
import { db } from "@/server/db";
import type { AssignmentInput, AssignmentStatus } from "./schema";

// Assignments carry their own userId (ADR-007). The service makes sure the
// course an assignment is attached to belongs to the same user.

async function courseBelongsToUser(userId: string, courseId: string) {
  return (await db.course.count({ where: { id: courseId, userId } })) === 1;
}

function toPlain<T extends { weight: { toNumber(): number } | null }>(a: T) {
  return { ...a, weight: a.weight === null ? null : a.weight.toNumber() };
}

export async function getAssignment(userId: string, id: string) {
  const assignment = await db.assignment.findFirst({
    where: { id, userId },
    include: { course: { select: { id: true, title: true, code: true } } },
  });
  return assignment ? toPlain(assignment) : null;
}

/**
 * Work still to do, soonest first (overdue items come first because their
 * due date is earliest; undated items last). Dropped courses are left out.
 */
export async function listPendingAssignments(userId: string, options: { limit?: number } = {}) {
  const rows = await db.assignment.findMany({
    where: { userId, status: { not: "SUBMITTED" }, course: { status: { not: "DROPPED" } } },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: options.limit,
    include: { course: { select: { id: true, title: true, code: true } } },
  });
  return rows.map(toPlain);
}

export type AssignmentWriteResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; reason: "not-found" | "course-not-found" };

export async function createAssignment(
  userId: string,
  input: AssignmentInput,
): Promise<AssignmentWriteResult<{ id: string }>> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const assignment = await db.assignment.create({ data: { ...input, userId } });
  return { ok: true, data: { id: assignment.id } };
}

export async function updateAssignment(userId: string, id: string, input: AssignmentInput): Promise<AssignmentWriteResult> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const { count } = await db.assignment.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, data: undefined } : { ok: false, reason: "not-found" };
}

export async function setAssignmentStatus(userId: string, id: string, status: AssignmentStatus): Promise<boolean> {
  const { count } = await db.assignment.updateMany({ where: { id, userId }, data: { status } });
  return count === 1;
}

export async function deleteAssignment(userId: string, id: string): Promise<boolean> {
  const { count } = await db.assignment.deleteMany({ where: { id, userId } });
  return count === 1;
}
