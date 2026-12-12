import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getCalendarItems } from "@/modules/calendar/service";
import { createReminder, listUpcomingReminders } from "@/modules/reminders/service";
import { FeeSchema, PaymentSchema } from "./schema";
import { addPayment, createFee, deleteFee, deletePayment, getFee, lastCurrency, listFeeDeadlines, listFees, updateFee } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const NOW = new Date("2026-12-11T09:00:00Z");
const fee = (o: Record<string, string> = {}) =>
  FeeSchema.parse({ label: "Tuition, Semester I", kind: "TUITION", amount: "12,000", currency: "etb", termId: "", dueDate: "2026-12-20", note: "", ...o });
const pay = (feeItemId: string, o: Record<string, string> = {}) =>
  PaymentSchema.parse({ feeItemId, kind: "PAYMENT", amount: "5000", paidOn: "2026-12-01", method: "Telebirr", reference: "TX1", note: "", ...o });

async function created(p: ReturnType<typeof createFee>) {
  const r = await p;
  if (!r.ok) throw new Error("setup failed");
  return r.id;
}

describe("fee ledger (ADR-031)", () => {
  it("validates input: positive amounts, 3-letter currency, upper-cased", () => {
    expect(fee().currency).toBe("ETB");
    expect(fee().amount).toBe("12000");
    expect(FeeSchema.safeParse({ ...fee(), amount: "0", dueDate: "", termId: "", note: "" }).success).toBe(false);
    expect(FeeSchema.safeParse({ label: "x", kind: "TUITION", amount: "1.234", currency: "ETB", termId: "", dueDate: "", note: "" }).success).toBe(false);
    expect(FeeSchema.safeParse({ label: "x", kind: "TUITION", amount: "10", currency: "Birr", termId: "", dueDate: "", note: "" }).success).toBe(false);
  });

  it("computes balance and status from payments, never stored", async () => {
    const user = await createTestUser("a@example.com");
    const id = await created(createFee(user.id, fee()));
    expect((await getFee(user.id, id, NOW))!.summary).toMatchObject({ balanceCents: 1_200_000, status: "UNPAID" });
    await addPayment(user.id, pay(id));
    await addPayment(user.id, pay(id, { kind: "DISCOUNT", amount: "2000" }));
    const f = (await getFee(user.id, id, NOW))!;
    expect(f.summary).toMatchObject({ balanceCents: 500_000, status: "PARTLY_PAID" });
    expect(f.payments.map((p) => p.method)).toEqual(["Telebirr", "Telebirr"]);
    // After the due date with money left: overdue.
    expect((await getFee(user.id, id, new Date("2026-12-21T09:00:00Z")))!.summary.status).toBe("OVERDUE");
    await addPayment(user.id, pay(id, { amount: "5000" }));
    expect((await getFee(user.id, id, NOW))!.summary.status).toBe("PAID");
    expect(await lastCurrency(user.id)).toBe("ETB");
  });

  it("totals per currency and lists unpaid fees with a due date as deadlines", async () => {
    const user = await createTestUser("b@example.com");
    const a = await created(createFee(user.id, fee()));
    await created(createFee(user.id, fee({ label: "Exam fee", kind: "EXAM", amount: "50", currency: "USD", dueDate: "" })));
    const paid = await created(createFee(user.id, fee({ label: "Registration", amount: "300" })));
    await addPayment(user.id, pay(paid, { amount: "300" }));
    const { totals } = await listFees(user.id, NOW);
    expect(totals.map((t) => [t.currency, t.owedCents, t.outstandingCents])).toEqual([
      ["ETB", 1_230_000, 1_200_000],
      ["USD", 5_000, 5_000],
    ]);
    expect((await listFeeDeadlines(user.id, NOW)).map((f) => f.id)).toEqual([a]);
  });

  it("shows due dates on the calendar and allows reminders before them", async () => {
    const user = await createTestUser("c@example.com");
    const id = await created(createFee(user.id, fee()));
    const items = await getCalendarItems(user.id, { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2027-01-01T00:00:00Z") }, "UTC");
    expect(items.find((i) => i.type === "fee")).toMatchObject({ title: "Tuition, Semester I due", day: "2026-12-20", done: false, href: `/fees/${id}` });

    // "1 day before" counts back from 09:00 on the due date.
    expect(await createReminder(user.id, { targetType: "fee", targetId: id, offsetMinutes: 24 * 60, at: null }, NOW)).toMatchObject({ ok: true });
    const [r] = await listUpcomingReminders(user.id, NOW);
    expect(r).toMatchObject({ kind: "Fee", title: "Tuition, Semester I", href: `/fees/${id}` });
    expect(r.remindAt.toISOString()).toBe("2026-12-19T09:00:00.000Z");

    // Deleting the fee removes its payments and reminders.
    await addPayment(user.id, pay(id));
    expect(await deleteFee(user.id, id)).toBe(true);
    expect(await db.feePayment.count()).toBe(0);
    expect(await db.reminder.count()).toBe(0);
  });

  it("keeps every student's fees private (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobsTerm = await db.term.create({ data: { userId: bob.id, name: "Bob's term", type: "SEMESTER", startDate: new Date("2026-09-01"), endDate: new Date("2027-01-31") } });
    const bobsFee = await created(createFee(bob.id, fee()));
    const bobsPayment = await addPayment(bob.id, pay(bobsFee));

    expect(await getFee(alice.id, bobsFee)).toBeNull();
    expect((await listFees(alice.id)).fees).toEqual([]);
    expect(await updateFee(alice.id, bobsFee, fee({ amount: "1" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await createFee(alice.id, fee({ termId: bobsTerm.id }))).toEqual({ ok: false, reason: "term-not-found" });
    expect(await addPayment(alice.id, pay(bobsFee))).toEqual({ ok: false, reason: "not-found" });
    expect(await deletePayment(alice.id, bobsPayment.ok ? bobsPayment.id : "")).toBe(false);
    expect(await deleteFee(alice.id, bobsFee)).toBe(false);
    expect(await createReminder(alice.id, { targetType: "fee", targetId: bobsFee, offsetMinutes: 60, at: null }, NOW)).toEqual({ ok: false, reason: "not-found" });
    expect((await getFee(bob.id, bobsFee))!.summary.balanceCents).toBe(700_000);
  });
});
