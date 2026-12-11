import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { toPlainAssessment } from "@/modules/assessments/service";
import { db } from "@/server/db";
import type { CourseInput, CourseStatus } from "./schema";

// Prisma returns Decimal objects, which can't be passed to Client Components.
// Courses leave this service with `credits` as a plain number.
function toPlain<T extends { credits: Prisma.Decimal | null }>(course: T) {
  return { ...course, credits: course.credits === null ? null : course.credits.toNumber() };
}

/** A course may only be linked to a term the same user owns. */
async function termBelongsToUser(userId: string, termId: string | null) {
  if (termId === null) return true;
  return (await db.term.count({ where: { id: termId, userId } })) === 1;
}

export async function listCourses(userId: string, filter: { status?: CourseStatus } = {}) {
  const courses = await db.course.findMany({
    where: { userId, status: filter.status },
    orderBy: [{ status: "asc" }, { title: "asc" }],
    include: {
      term: { select: { id: true, name: true } },
      _count: { select: { assignments: { where: { status: { not: "SUBMITTED" } } } } },
    },
  });
  return courses.map(toPlain);
}

export async function getCourse(userId: string, id: string) {
  const course = await db.course.findFirst({
    where: { id, userId },
    include: {
      term: { select: { id: true, name: true } },
      assignments: {
        orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      },
      assessments: {
        orderBy: [{ scheduledAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
        include: { result: true },
      },
    },
  });
  if (!course) return null;
  return {
    ...toPlain(course),
    assignments: course.assignments.map((a) => ({ ...a, weight: a.weight === null ? null : a.weight.toNumber() })),
    assessments: course.assessments.map(toPlainAssessment),
  };
}

export type CreateCourseResult = { ok: true; id: string } | { ok: false; reason: "term-not-found" };

export async function createCourse(userId: string, input: CourseInput): Promise<CreateCourseResult> {
  if (!(await termBelongsToUser(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const course = await db.course.create({ data: { ...input, userId } });
  return { ok: true, id: course.id };
}

export type UpdateCourseResult = { ok: true } | { ok: false; reason: "not-found" | "term-not-found" };

export async function updateCourse(userId: string, id: string, input: CourseInput): Promise<UpdateCourseResult> {
  if (!(await termBelongsToUser(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const { count } = await db.course.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

/** Also deletes the course's assignments (ON DELETE CASCADE). */
export async function deleteCourse(userId: string, id: string): Promise<boolean> {
  const { count } = await db.course.deleteMany({ where: { id, userId } });
  return count === 1;
}

/**
 * Per active course: how much assigned work is submitted, and the inputs for
 * "grade so far". Only recorded data is used; nothing is estimated.
 */
export async function listCourseProgress(userId: string) {
  const courses = await db.course.findMany({
    where: { userId, status: "ACTIVE" },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      code: true,
      assignments: { select: { status: true } },
      assessments: { select: { weight: true, result: { select: { score: true, maxScore: true } } } },
    },
  });
  const num = (d: { toNumber(): number } | null | undefined) => (d ? d.toNumber() : null);
  return courses.map((c) => ({
    id: c.id,
    title: c.title,
    code: c.code,
    assignmentsTotal: c.assignments.length,
    assignmentsSubmitted: c.assignments.filter((a) => a.status === "SUBMITTED").length,
    gradeItems: c.assessments.map((a) => ({ weight: num(a.weight), score: num(a.result?.score), maxScore: num(a.result?.maxScore) })),
  }));
}
