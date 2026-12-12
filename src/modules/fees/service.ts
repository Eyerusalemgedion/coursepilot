import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { todayDateOnly } from "@/lib/dates";
import { feeSummary, totalsByCurrency } from "@/lib/fees";
import { checkUpload, RECEIPT_MAX_BYTES, RECEIPT_TYPES, removeStoredBytes, storeFile, type UploadProblem } from "@/modules/files/service";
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
  payments: {
    orderBy: [{ paidOn: "desc" as const }, { createdAt: "desc" as const }],
    include: {
      receipts: {
        orderBy: { createdAt: "asc" as const },
        select: { id: true, file: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } } },
      },
    },
  },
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

/** Receipt files under these payments: their rows are deleted with the payments, the bytes right after. */
async function receiptFiles(tx: Prisma.TransactionClient, userId: string, where: Prisma.FeePaymentWhereInput) {
  return tx.storedFile.findMany({ where: { userId, feeReceipt: { feePayment: { ...where, userId } } }, select: { id: true, storageKey: true } });
}

async function deleteWithReceipts(userId: string, payments: Prisma.FeePaymentWhereInput, deleteRow: (tx: Prisma.TransactionClient) => Promise<number>) {
  const { count, keys } = await db.$transaction(async (tx) => {
    const files = await receiptFiles(tx, userId, payments);
    const count = await deleteRow(tx);
    if (count === 0) return { count, keys: [] };
    await tx.storedFile.deleteMany({ where: { userId, id: { in: files.map((f) => f.id) } } });
    return { count, keys: files.map((f) => f.storageKey) };
  });
  await removeStoredBytes(keys);
  return count === 1;
}

/** Deletes the fee with its payments, receipts and reminders. Only from the student's own delete button. */
export async function deleteFee(userId: string, id: string) {
  return deleteWithReceipts(userId, { feeItemId: id }, async (tx) => (await tx.feeItem.deleteMany({ where: { id, userId } })).count);
}

export async function addPayment(userId: string, input: PaymentInput): Promise<FeeWriteResult> {
  const fee = await db.feeItem.findFirst({ where: { id: input.feeItemId, userId }, select: { id: true } });
  if (!fee) return { ok: false, reason: "not-found" };
  const row = await db.feePayment.create({ data: { ...input, userId }, select: { id: true } });
  return { ok: true, id: row.id };
}

/** Deletes the payment and its receipt files. */
export async function deletePayment(userId: string, id: string) {
  return deleteWithReceipts(userId, { id }, async (tx) => (await tx.feePayment.deleteMany({ where: { id, userId } })).count);
}

export type ReceiptResult = { ok: true } | { ok: false; reason: "not-found" | "too-many" | UploadProblem };
export const MAX_RECEIPTS_PER_PAYMENT = 5;

/** Attaches a receipt (PDF, PNG, JPEG or WebP, ≤ 5 MB) to one of the student's payments. */
export async function addReceipt(userId: string, paymentId: string, upload: { bytes: Uint8Array; name: string }): Promise<ReceiptResult> {
  const payment = await db.feePayment.findFirst({ where: { id: paymentId, userId }, select: { id: true, _count: { select: { receipts: true } } } });
  if (!payment) return { ok: false, reason: "not-found" };
  if (payment._count.receipts >= MAX_RECEIPTS_PER_PAYMENT) return { ok: false, reason: "too-many" };
  const checked = await checkUpload(upload, { maxBytes: RECEIPT_MAX_BYTES, types: RECEIPT_TYPES });
  if (!checked.ok) return { ok: false, reason: checked.problem };
  await storeFile(userId, checked.file, (tx, fileId) => tx.feeReceipt.create({ data: { userId, feePaymentId: payment.id, fileId } }));
  return { ok: true };
}

/** Removes one receipt and its file. */
export async function deleteReceipt(userId: string, receiptId: string) {
  const receipt = await db.feeReceipt.findFirst({ where: { id: receiptId, userId }, select: { file: { select: { id: true, storageKey: true } } } });
  if (!receipt) return false;
  // Deleting the file row also deletes the receipt row (cascade).
  const { count } = await db.storedFile.deleteMany({ where: { id: receipt.file.id, userId } });
  await removeStoredBytes(count === 1 ? [receipt.file.storageKey] : []);
  return count === 1;
}

/** Fees not yet settled that have a due date, soonest first, for the deadlines page. */
export async function listFeeDeadlines(userId: string, now: Date = new Date()) {
  const { fees } = await listFees(userId, now);
  return fees.filter((f) => f.dueDate && f.summary.balanceCents > 0);
}
