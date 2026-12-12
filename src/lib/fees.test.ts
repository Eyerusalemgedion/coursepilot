import { describe, expect, it } from "vitest";
import { feeSummary, formatCents, toCents, totalsByCurrency } from "./fees";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const TODAY = day("2026-12-11");

describe("feeSummary", () => {
  const fee = { amount: "12000.00", dueDate: day("2026-12-20") };

  it("is unpaid with no payments, and overdue once the due date has passed", () => {
    expect(feeSummary(fee, [], TODAY)).toMatchObject({ balanceCents: 1_200_000, status: "UNPAID" });
    expect(feeSummary({ ...fee, dueDate: day("2026-12-10") }, [], TODAY).status).toBe("OVERDUE");
    // Due today is not overdue yet.
    expect(feeSummary({ ...fee, dueDate: TODAY }, [], TODAY).status).toBe("UNPAID");
  });

  it("subtracts payments and discounts, adds refunds back", () => {
    const s = feeSummary(fee, [
      { kind: "PAYMENT", amount: "5000" },
      { kind: "DISCOUNT", amount: "3000.50" },
      { kind: "REFUND", amount: "500" },
    ], TODAY);
    expect(s).toMatchObject({ paidCents: 500_000, discountCents: 300_050, refundCents: 50_000, balanceCents: 449_950, status: "PARTLY_PAID" });
  });

  it("is paid in full at zero, and in credit when overpaid", () => {
    expect(feeSummary(fee, [{ kind: "PAYMENT", amount: "12000" }], TODAY).status).toBe("PAID");
    expect(feeSummary(fee, [{ kind: "PAYMENT", amount: "12500" }], TODAY)).toMatchObject({ status: "IN_CREDIT", balanceCents: -50_000 });
  });

  it("has no rounding drift with many small payments", () => {
    const tenCents = Array.from({ length: 30 }, () => ({ kind: "PAYMENT" as const, amount: "0.10" }));
    expect(feeSummary({ amount: "3.00", dueDate: null }, tenCents, TODAY).status).toBe("PAID");
  });
});

describe("money helpers", () => {
  it("converts and formats", () => {
    expect(toCents("1234.5")).toBe(123_450);
    expect(formatCents(123_450)).toBe("1,234.50");
    expect(formatCents(-5)).toBe("-0.05");
  });

  it("totals per currency without converting", () => {
    const etb = feeSummary({ amount: "100", dueDate: null }, [{ kind: "PAYMENT", amount: "40" }], TODAY);
    const etb2 = feeSummary({ amount: "50", dueDate: null }, [{ kind: "PAYMENT", amount: "60" }], TODAY);
    const usd = feeSummary({ amount: "20", dueDate: null }, [], TODAY);
    expect(totalsByCurrency([{ currency: "USD", summary: usd }, { currency: "ETB", summary: etb }, { currency: "ETB", summary: etb2 }])).toEqual([
      { currency: "ETB", owedCents: 15_000, settledCents: 10_000, outstandingCents: 6_000, creditCents: 1_000 },
      { currency: "USD", owedCents: 2_000, settledCents: 0, outstandingCents: 2_000, creditCents: 0 },
    ]);
  });
});
