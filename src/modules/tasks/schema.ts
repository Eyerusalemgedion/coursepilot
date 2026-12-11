import * as z from "zod";
import { zonedDateTimeToUtc } from "@/lib/dates";
import { optionalId, optionalText, requiredId, requiredText } from "@/lib/zod-helpers";

export const TASK_KINDS = ["TASK", "STUDY_SESSION", "EVENT"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  TASK: "To-do",
  STUDY_SESSION: "Study session",
  EVENT: "Event",
};

export function taskSchema(timeZone: string) {
  return z
    .object({
      title: requiredText(200, "Title"),
      notes: optionalText(2000, "Notes"),
      kind: z.enum(TASK_KINDS, { error: "Please choose a type." }),
      dueAt: z.string().transform((v, ctx) => {
        if (v.trim() === "") return null;
        const instant = zonedDateTimeToUtc(v.trim(), timeZone);
        if (!instant) {
          ctx.addIssue({ code: "custom", message: "Please enter a valid date and time." });
          return z.NEVER;
        }
        return instant;
      }),
      durationMinutes: z
        .string()
        .trim()
        .transform((v, ctx) => {
          if (v === "") return null;
          const n = Number(v);
          if (!Number.isInteger(n) || n < 1 || n > 24 * 60) {
            ctx.addIssue({ code: "custom", message: "Length must be a whole number of minutes, from 1 to 1440." });
            return z.NEVER;
          }
          return n;
        }),
      courseId: optionalId,
    })
    .transform((t) => ({ ...t, durationMinutes: t.kind === "TASK" ? null : t.durationMinutes }))
    .superRefine((t, ctx) => {
      if (t.kind !== "TASK" && t.dueAt === null) {
        ctx.addIssue({ code: "custom", path: ["dueAt"], message: "Study sessions and events need a start time." });
      }
    });
}

export type TaskInput = z.infer<ReturnType<typeof taskSchema>>;
export const TASK_FIELDS = ["title", "notes", "kind", "dueAt", "durationMinutes", "courseId"] as const;

export const TaskDoneSchema = z.object({ id: requiredId, done: z.enum(["true", "false"]).transform((v) => v === "true") });
