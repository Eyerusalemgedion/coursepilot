import * as z from "zod";
import { zonedDateTimeToUtc } from "@/lib/dates";
import { optionalDecimal, optionalText, requiredId, requiredText } from "@/lib/zod-helpers";

export const ASSIGNMENT_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "SUBMITTED"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
};

// The due date is typed in the user's own time zone, so the schema needs it
// to turn "2026-09-01T23:59" into the right UTC instant.
export function assignmentSchema(timeZone: string) {
  return z.object({
    courseId: requiredId,
    title: requiredText(200, "Title"),
    description: optionalText(2000, "Description"),
    dueAt: z.string().transform((v, ctx) => {
      if (v.trim() === "") return null;
      const instant = zonedDateTimeToUtc(v.trim(), timeZone);
      if (!instant) {
        ctx.addIssue({ code: "custom", message: "Due date must be a valid date and time." });
        return z.NEVER;
      }
      return instant;
    }),
    status: z.enum(ASSIGNMENT_STATUSES, { error: "Please choose a status." }),
    weight: optionalDecimal("Weight", 0, 100),
  });
}

export type AssignmentInput = z.infer<ReturnType<typeof assignmentSchema>>;
export const ASSIGNMENT_FIELDS = ["courseId", "title", "description", "dueAt", "status", "weight"] as const;

export const AssignmentStatusSchema = z.object({
  id: requiredId,
  status: z.enum(ASSIGNMENT_STATUSES),
});
