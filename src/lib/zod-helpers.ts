import * as z from "zod";

// Small Zod building blocks shared by form schemas. Form fields arrive as
// strings; an empty optional field becomes null.

export const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .transform((v) => (v === "" ? null : v));

export const requiredText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, { error: `${label} is required.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

/** "" -> null, "3.5" -> 3.5, within [min, max] with at most 2 decimals. */
export const optionalDecimal = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = Number(v);
      if (!Number.isFinite(n) || !/^\d+(\.\d{1,2})?$/.test(v)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a number with at most 2 decimals.` });
        return z.NEVER;
      }
      if (n < min || n > max) {
        ctx.addIssue({ code: "custom", message: `${label} must be between ${min} and ${max}.` });
        return z.NEVER;
      }
      return n;
    });

/** An optional ID chosen from a list ("" means none). Ownership is checked in the service. */
export const optionalId = z
  .string()
  .trim()
  .max(64)
  .transform((v) => (v === "" ? null : v));

export const requiredId = z.string().trim().min(1, { error: "Missing ID." }).max(64);
