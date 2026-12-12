// Fee balances (ADR-031). Worked out from the recorded payments every time,
// never stored, so the number can't drift from the records (like "grade so
// far", ADR-014). Money is handled in cents (integers) to avoid rounding
// errors with decimals.

export type FeeStatus = "PAID" | "PARTLY_PAID" | "UNPAID" | "OVERDUE" | "IN_CREDIT";
export type PaymentKind = "PAYMENT" | "DISCOUNT" | "REFUND";

export const FEE_STATUS_LABELS: Record<FeeStatus, string> = {
  PAID: "Paid in full",
  PARTLY_PAID: "Partly paid",
  UNPAID: "Not paid",
  OVERDUE: "Overdue",
  IN_CREDIT: "Paid more than owed",
};

/** "1234.5" -> 123450. Amounts come from DECIMAL(12,2), so at most 2 decimals. */
export function toCents(amount: string | number | { toString(): string }): number {
  return Math.round(Number(amount.toString()) * 100);
}

/** 123450 -> "1,234.50" (no currency symbol; the code is shown next to it). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}${whole}.${String(abs % 100).padStart(2, "0")}`;
}

export const formatMoney = (cents: number, currency: string) => `${formatCents(cents)} ${currency}`;

export type FeeSummary = {
  owedCents: number;
  paidCents: number;
  discountCents: number;
  refundCents: number;
  /** What is still owed; negative when the student paid more than owed. */
  balanceCents: number;
  status: FeeStatus;
};

/**
 * balance = amount − payments − discounts + refunds.
 * `today` and `dueDate` are calendar dates (UTC midnight), so "overdue" means
 * the due date is before today in the student's time zone.
 */
export function feeSummary(
  fee: { amount: string | number | { toString(): string }; dueDate: Date | null },
  payments: { kind: PaymentKind; amount: string | number | { toString(): string } }[],
  today: Date,
): FeeSummary {
  const owedCents = toCents(fee.amount);
  const sum = (kind: PaymentKind) => payments.filter((p) => p.kind === kind).reduce((n, p) => n + toCents(p.amount), 0);
  const paidCents = sum("PAYMENT");
  const discountCents = sum("DISCOUNT");
  const refundCents = sum("REFUND");
  const balanceCents = owedCents - paidCents - discountCents + refundCents;
  let status: FeeStatus;
  if (balanceCents < 0) status = "IN_CREDIT";
  else if (balanceCents === 0) status = "PAID";
  else if (fee.dueDate && fee.dueDate.getTime() < today.getTime()) status = "OVERDUE";
  else if (paidCents + discountCents - refundCents > 0) status = "PARTLY_PAID";
  else status = "UNPAID";
  return { owedCents, paidCents, discountCents, refundCents, balanceCents, status };
}

export type CurrencyTotal = { currency: string; owedCents: number; settledCents: number; outstandingCents: number; creditCents: number };

/** Totals per currency, never converted between currencies. */
export function totalsByCurrency(fees: { currency: string; summary: FeeSummary }[]): CurrencyTotal[] {
  const map = new Map<string, CurrencyTotal>();
  for (const { currency, summary: s } of fees) {
    const t = map.get(currency) ?? { currency, owedCents: 0, settledCents: 0, outstandingCents: 0, creditCents: 0 };
    t.owedCents += s.owedCents;
    t.settledCents += s.owedCents - s.balanceCents;
    if (s.balanceCents > 0) t.outstandingCents += s.balanceCents;
    else t.creditCents += -s.balanceCents;
    map.set(currency, t);
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}
