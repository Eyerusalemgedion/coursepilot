import * as z from "zod";
import { zonedDateTimeToUtc } from "@/lib/dates";
import { optionalDecimal, optionalText, requiredId, requiredText } from "@/lib/zod-helpers";

export const ASSESSMENT_KINDS = ["EXAM", "QUIZ", "PROJECT", "OTHER"] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];

export const ASSESSMENT_KIND_LABELS: Record<AssessmentKind, string> = {
  EXAM: "Exam",
  QUIZ: "Quiz",
  PROJECT: "Graded project",
  OTHER: "Other",
};

// Like assignments, the date is typed in the user's time zone.
export function assessmentSchema(timeZone: string) {
  return z.object({
    courseId: requiredId,
    title: requiredText(200, "Title"),
    kind: z.enum(ASSESSMENT_KINDS, { error: "Please choose a type." }),
    scheduledAt: z.string().transform((v, ctx) => {
      if (v.trim() === "") return null;
      const instant = zonedDateTimeToUtc(v.trim(), timeZone);
      if (!instant) {
        ctx.addIssue({ code: "custom", message: "Date must be a valid date and time." });
        return z.NEVER;
      }
      return instant;
    }),
    location: optionalText(120, "Location"),
    weight: optionalDecimal("Weight", 0, 100),
  });
}

export type AssessmentInput = z.infer<ReturnType<typeof assessmentSchema>>;
export const ASSESSMENT_FIELDS = ["courseId", "title", "kind", "scheduledAt", "location", "weight"] as const;

// A result needs a number (score out of max) or a grade label, or both.
export const ResultSchema = z
  .object({
    assessmentId: requiredId,
    score: optionalDecimal("Score", 0, 100_000),
    maxScore: optionalDecimal("Out of", 0, 100_000),
    grade: optionalText(20, "Grade"),
    feedback: optionalText(2000, "Feedback"),
  })
  .superRefine((r, ctx) => {
    if (r.score !== null && r.maxScore === null) {
      ctx.addIssue({ code: "custom", path: ["maxScore"], message: "Enter what the score is out of." });
    }
    if (r.maxScore !== null && r.maxScore <= 0) {
      ctx.addIssue({ code: "custom", path: ["maxScore"], message: "Out of must be more than 0." });
    }
    if (r.maxScore !== null && r.score === null) {
      ctx.addIssue({ code: "custom", path: ["score"], message: "Enter your score, or clear Out of." });
    }
    if (r.score === null && r.grade === null) {
      ctx.addIssue({ code: "custom", path: ["score"], message: "Enter a score or a grade." });
    }
  });

export type ResultInput = z.infer<typeof ResultSchema>;
export const RESULT_FIELDS = ["assessmentId", "score", "maxScore", "grade", "feedback"] as const;
