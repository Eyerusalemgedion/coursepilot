import * as z from "zod";
import { parseDateOnly } from "@/lib/dates";
import { requiredText } from "@/lib/zod-helpers";

export const TERM_TYPES = ["SEMESTER", "TRIMESTER", "QUARTER", "OTHER"] as const;

export const TERM_TYPE_LABELS: Record<(typeof TERM_TYPES)[number], string> = {
  SEMESTER: "Semester",
  TRIMESTER: "Trimester",
  QUARTER: "Quarter",
  OTHER: "Other",
};

const calendarDate = (label: string) =>
  z.string().transform((v, ctx) => {
    if (v.trim() === "") {
      ctx.addIssue({ code: "custom", message: `${label} is required.` });
      return z.NEVER;
    }
    const date = parseDateOnly(v.trim());
    if (!date) {
      ctx.addIssue({ code: "custom", message: `${label} must be a valid date.` });
      return z.NEVER;
    }
    return date;
  });

export const TermSchema = z
  .object({
    name: requiredText(100, "Name"),
    type: z.enum(TERM_TYPES, { error: "Please choose a term type." }),
    startDate: calendarDate("Start date"),
    endDate: calendarDate("End date"),
  })
  .refine((t) => t.endDate.getTime() >= t.startDate.getTime(), {
    error: "End date must be on or after the start date.",
    path: ["endDate"],
  });

export type TermInput = z.infer<typeof TermSchema>;
export const TERM_FIELDS = ["name", "type", "startDate", "endDate"] as const;
