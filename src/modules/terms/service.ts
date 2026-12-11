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
    include: { _count: { select: { courses: true } } },
  });
}

export async function getTerm(userId: string, id: string) {
  return db.term.findFirst({ where: { id, userId } });
}

export async function createTerm(userId: string, input: TermInput) {
  return db.term.create({ data: { ...input, userId } });
}

export async function updateTerm(userId: string, id: string, input: TermInput): Promise<boolean> {
  const { count } = await db.term.updateMany({ where: { id, userId }, data: input });
  return count === 1;
}

/** Courses in the term are kept and become "no term" (ON DELETE SET NULL). */
export async function deleteTerm(userId: string, id: string): Promise<boolean> {
  const { count } = await db.term.deleteMany({ where: { id, userId } });
  return count === 1;
}
