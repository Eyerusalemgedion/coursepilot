import "server-only";
import { db } from "@/server/db";
import type { TermInput } from "./schema";

// Every function takes the session user's ID and only touches that user's rows.
// Updates and deletes use `updateMany`/`deleteMany` with `{ id, userId }` so a
// row owned by someone else simply isn't matched; they return whether a row changed.

export async function listTerms(userId: string) {
  return db.term.findMany({
    where: { userId },
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
    include: { _count: { select: { courses: true } }, academicYear: { select: { id: true, label: true } } },
  });
}

/** A term may only sit under an academic year the same user owns. */
async function yearBelongsToUser(userId: string, academicYearId: string | null) {
  if (academicYearId === null) return true;
  return (await db.academicYear.count({ where: { id: academicYearId, userId } })) === 1;
}

export async function getTerm(userId: string, id: string) {
  return db.term.findFirst({ where: { id, userId } });
}

export type TermWriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "year-not-found" };

export async function createTerm(userId: string, input: TermInput): Promise<TermWriteResult> {
  if (!(await yearBelongsToUser(userId, input.academicYearId))) return { ok: false, reason: "year-not-found" };
  const term = await db.term.create({ data: { ...input, userId } });
  return { ok: true, id: term.id };
}

export async function updateTerm(userId: string, id: string, input: TermInput): Promise<TermWriteResult> {
  if (!(await yearBelongsToUser(userId, input.academicYearId))) return { ok: false, reason: "year-not-found" };
  const { count } = await db.term.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

/** Courses in the term are kept and become "no term" (ON DELETE SET NULL). */
export async function deleteTerm(userId: string, id: string): Promise<boolean> {
  const { count } = await db.term.deleteMany({ where: { id, userId } });
  return count === 1;
}
