import * as z from "zod";
import { zonedDateTimeToUtc } from "@/lib/dates";
import { requiredId } from "@/lib/zod-helpers";

export const REMINDER_TARGETS = ["assignment", "assessment", "task", "fee"] as const;
export type ReminderTarget = (typeof REMINDER_TARGETS)[number];

// "When" options; numbers are minutes before the item's date.
export const REMINDER_OFFSETS = {
  "1h": 60,
  "1d": 24 * 60,
  "3d": 3 * 24 * 60,
  "1w": 7 * 24 * 60,
} as const;
export const REMINDER_WHEN_LABELS: Record<keyof typeof REMINDER_OFFSETS | "custom", string> = {
  "1h": "1 hour before",
  "1d": "1 day before",
  "3d": "3 days before",
  "1w": "1 week before",
  custom: "At a time I choose",
};

export function reminderSchema(timeZone: string) {
  return z
    .object({
      targetType: z.enum(REMINDER_TARGETS),
      targetId: requiredId,
      when: z.enum(["1h", "1d", "3d", "1w", "custom"], { error: "Please choose when to be reminded." }),
      customAt: z.string(),
    })
    .transform((v, ctx) => {
      if (v.when !== "custom") {
        return { targetType: v.targetType, targetId: v.targetId, offsetMinutes: REMINDER_OFFSETS[v.when], at: null };
      }
      const at = v.customAt.trim() === "" ? null : zonedDateTimeToUtc(v.customAt.trim(), timeZone);
      if (!at) {
        ctx.addIssue({ code: "custom", path: ["customAt"], message: "Choose the date and time for the reminder." });
        return z.NEVER;
      }
      return { targetType: v.targetType, targetId: v.targetId, offsetMinutes: null, at };
    });
}

export type ReminderInput = z.infer<ReturnType<typeof reminderSchema>>;
export const REMINDER_FIELDS = ["targetType", "targetId", "when", "customAt"] as const;

export const SNOOZE_OPTIONS = { "1h": 60, "1d": 24 * 60 } as const;
