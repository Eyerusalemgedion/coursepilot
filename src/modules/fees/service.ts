import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { todayDateOnly } from "@/lib/dates";
import { feeSummary, totalsByCurrency } from "@/lib/fees";
import type { FeeInput, PaymentInput } from "./schema";

// Fee ledger (ADR-031): the student's own record. Same ownership rules as the
// rest of the app: every query has `userId`, writes use `{ id, userId }`, and a
// linked term must belong to the same user. Balances are computed on read.

export type FeeWriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "term-not-found" };

async function termIsTheirs(userId: string, termId: string | null) {
  return termId === null || (await db.term.count({ where: { id: termId, userId } })) === 1;
}

async function studentToday(userId: string, now: Date) {
  const p = await db.profile.findUnique({ where: { userId }, select: { timezone: true } });
  return todayDateOnly(now, p?.timezone ?? "UTC");
}

const feeInclude = {
  term: { select: { id: true, name: true } },
  payments: { orderBy: [{ paidOn: "desc" as const }, { createdAt: "desc" as const }] },
} satisfies Prisma.FeeItemInclude;

/** Every fee with its computed balance and status, plus totals per currency. */
export async function listFees(userId: string, now: Date = new Date()) {
  const [rows, today] = await Promise.all([
    db.feeItem.findMany({ where: { userId }, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }], include: feeInclude }),
    studentToday(userId, now),
  ]);
  const fees = rows.map((f) => ({ ...f, summary: feeSummary(f, f.payments, today) }));
  return { fees, totals: totalsByCurrency(fees) };
}

export async function getFee(userId: string, id: string, now: Date = new Date()) {
  const [fee, today] = await Promise.all([db.feeItem.findFirst({ where: { id, userId }, include: feeInclude }), studentToday(userId, now)]);
  return fee ? { ...fee, summary: feeSummary(fee, fee.payments, today) } : null;
}

/** The currency of the student's most recent fee, so the form can offer it again. */
export async function lastCurrency(userId: string) {
  return (await db.feeItem.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { currency: true } }))?.currency ?? null;
}

export async function createFee(userId: string, input: FeeInput): Promise<FeeWriteResult> {
  if (!(await termIsTheirs(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const row = await db.feeItem.create({ data: { ...input, userId }, select: { id: true } });
  return { ok: true, id: row.id };
}

export async function updateFee(userId: string, id: string, input: FeeInput): Promise<FeeWriteResult> {
  if (!(await termIsTheirs(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const { count } = await db.feeItem.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

/** Deletes the fee with its payments and reminders. Only from the student's own delete button. */
export async function deleteFee(userId: string, id: string) {
  const { count } = await db.feeItem.deleteMany({ where: { id, userId } });
  return count === 1;
}

export async function addPayment(userId: string, input: PaymentInput): Promise<FeeWriteResult> {
  const fee = await db.feeItem.findFirst({ where: { id: input.feeItemId, userId }, select: { id: true } });
  if (!fee) return { ok: false, reason: "not-found" };
  const row = await db.feePayment.create({ data: { ...input, userId }, select: { id: true } });
  return { ok: true, id: row.id };
}

export async function deletePayment(userId: string, id: string) {
  const { count } = await db.feePayment.deleteMany({ where: { id, userId } });
  return count === 1;
}

/** Fees not yet settled that have a due date, soonest first, for the deadlines page. */
export async function listFeeDeadlines(userId: string, now: Date = new Date()) {
  const { fees } = await listFees(userId, now);
  return fees.filter((f) => f.dueDate && f.summary.balanceCents > 0);
}
