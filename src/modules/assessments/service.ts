import "server-only";
import { db } from "@/server/db";
import type { AssessmentInput, ResultInput } from "./schema";

// Same ownership pattern as assignments (ADR-007, ADR-013): every query is
// scoped by userId, and a parent must belong to the same user before linking.

type Dec = { toNumber(): number } | null;
const num = (d: Dec) => (d === null ? null : d.toNumber());

type PlainResult<R> = R extends { score: Dec; maxScore: Dec }
  ? Omit<R, "score" | "maxScore"> & { score: number | null; maxScore: number | null }
  : R;
type PlainAssessment<T> = Omit<T, "weight" | "result"> & { weight: number | null } & (T extends { result: infer R }
    ? { result: PlainResult<R> }
    : unknown);

// Prisma Decimals can't be passed to Client Components; convert to numbers.
export function toPlainAssessment<T extends { weight: Dec }>(a: T): PlainAssessment<T> {
  const out: Record<string, unknown> = { ...a, weight: num(a.weight) };
  const result = (a as { result?: { score: Dec; maxScore: Dec } | null }).result;
  if (result) out.result = { ...result, score: num(result.score), maxScore: num(result.maxScore) };
  return out as PlainAssessment<T>;
}

async function courseBelongsToUser(userId: string, courseId: string) {
  return (await db.course.count({ where: { id: courseId, userId } })) === 1;
}

const courseSelect = { select: { id: true, title: true, code: true } } as const;

export async function getAssessment(userId: string, id: string) {
  const a = await db.assessment.findFirst({ where: { id, userId }, include: { course: courseSelect, result: true } });
  return a ? toPlainAssessment(a) : null;
}

/** Dated assessments from `now` on that have no result yet, soonest first. Dropped courses are left out. */
export async function listUpcomingAssessments(userId: string, options: { now: Date; limit?: number }) {
  const rows = await db.assessment.findMany({
    where: {
      userId,
      scheduledAt: { gte: options.now },
      result: { is: null },
      course: { status: { not: "DROPPED" } },
    },
    orderBy: { scheduledAt: "asc" },
    take: options.limit,
    include: { course: courseSelect },
  });
  return rows.map(toPlainAssessment);
}

export type AssessmentWriteResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; reason: "not-found" | "course-not-found" };

export async function createAssessment(userId: string, input: AssessmentInput): Promise<AssessmentWriteResult<{ id: string }>> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const a = await db.assessment.create({ data: { ...input, userId } });
  return { ok: true, data: { id: a.id } };
}

export async function updateAssessment(userId: string, id: string, input: AssessmentInput): Promise<AssessmentWriteResult> {
  if (!(await courseBelongsToUser(userId, input.courseId))) return { ok: false, reason: "course-not-found" };
  const { count } = await db.assessment.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, data: undefined } : { ok: false, reason: "not-found" };
}

/** Also deletes its result (ON DELETE CASCADE). */
export async function deleteAssessment(userId: string, id: string): Promise<boolean> {
  const { count } = await db.assessment.deleteMany({ where: { id, userId } });
  return count === 1;
}

/**
 * Creates or replaces the result of one of the user's assessments.
 * `origin` is always USER here: results are never AI-created.
 */
export async function saveResult(userId: string, input: ResultInput): Promise<boolean> {
  const { assessmentId, ...fields } = input;
  const owned = await db.assessment.count({ where: { id: assessmentId, userId } });
  if (owned !== 1) return false;
  await db.assessmentResult.upsert({
    where: { assessmentId },
    create: { ...fields, assessmentId, userId, origin: "USER" },
    update: { ...fields, origin: "USER" },
  });
  return true;
}

export async function deleteResult(userId: string, assessmentId: string): Promise<boolean> {
  const { count } = await db.assessmentResult.deleteMany({ where: { assessmentId, userId } });
  return count === 1;
}
