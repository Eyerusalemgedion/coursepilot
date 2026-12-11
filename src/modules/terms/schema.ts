import * as z from "zod";
import { optionalId, requiredDate, requiredText } from "@/lib/zod-helpers";

export const TERM_TYPES = ["SEMESTER", "TRIMESTER", "QUARTER", "OTHER"] as const;

export const TERM_TYPE_LABELS: Record<(typeof TERM_TYPES)[number], string> = {
  SEMESTER: "Semester",
  TRIMESTER: "Trimester",
  QUARTER: "Quarter",
  OTHER: "Other",
};

export const TermSchema = z
  .object({
    name: requiredText(100, "Name"),
    type: z.enum(TERM_TYPES, { error: "Please choose a term type." }),
    startDate: requiredDate("Start date"),
    endDate: requiredDate("End date"),
    academicYearId: optionalId,
  })
  .refine((t) => t.endDate.getTime() >= t.startDate.getTime(), {
    error: "End date must be on or after the start date.",
    path: ["endDate"],
  });

export type TermInput = z.infer<typeof TermSchema>;
export const TERM_FIELDS = ["name", "type", "startDate", "endDate", "academicYearId"] as const;
