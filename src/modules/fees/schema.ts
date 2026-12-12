import * as z from "zod";
import { optionalDate, optionalId, optionalText, requiredDate, requiredId, requiredText } from "@/lib/zod-helpers";

export const FEE_KINDS = ["TUITION", "REGISTRATION", "EXAM", "LIBRARY", "ACCOMMODATION", "OTHER"] as const;
export type FeeKind = (typeof FEE_KINDS)[number];
export const FEE_KIND_LABELS: Record<FeeKind, string> = {
  TUITION: "Tuition",
  REGISTRATION: "Registration",
  EXAM: "Exam fee",
  LIBRARY: "Library",
  ACCOMMODATION: "Accommodation",
  OTHER: "Other",
};

export const PAYMENT_KINDS = ["PAYMENT", "DISCOUNT", "REFUND"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  PAYMENT: "Payment",
  DISCOUNT: "Discount or scholarship",
  REFUND: "Refund",
};

/** A positive amount with at most 2 decimals, as a string for Prisma's Decimal. */
const money = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v !== "", { error: `${label} is required.` })
    .refine((v) => v === "" || /^\d{1,10}(\.\d{1,2})?$/.test(v), { error: `${label} must be a number with at most 2 decimals, for example 1500 or 1500.50.` })
    .refine((v) => !/^\d/.test(v) || Number(v) > 0, { error: `${label} must be more than 0.` });

export const FeeSchema = z.object({
  label: requiredText(120, "Name"),
  kind: z.enum(FEE_KINDS, { error: "Please choose a kind." }),
  amount: money("Amount"),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, { error: "Use the 3-letter currency code, for example ETB or USD." }),
  termId: optionalId,
  dueDate: optionalDate("Due date"),
  note: optionalText(500, "Note"),
});
export type FeeInput = z.infer<typeof FeeSchema>;
export const FEE_FIELDS = ["label", "kind", "amount", "currency", "termId", "dueDate", "note"] as const;

export const PaymentSchema = z.object({
  feeItemId: requiredId,
  kind: z.enum(PAYMENT_KINDS, { error: "Please choose what this is." }),
  amount: money("Amount"),
  paidOn: requiredDate("Date"),
  method: optionalText(60, "Paid by"),
  reference: optionalText(80, "Reference"),
  note: optionalText(300, "Note"),
});
export type PaymentInput = z.infer<typeof PaymentSchema>;
export const PAYMENT_FIELDS = ["feeItemId", "kind", "amount", "paidOn", "method", "reference", "note"] as const;
