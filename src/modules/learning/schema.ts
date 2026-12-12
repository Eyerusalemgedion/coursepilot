import * as z from "zod";
import { SPACE_COLOR_NAMES, SPACE_ICON_NAMES } from "@/lib/learning-spaces";
import { optionalDate, optionalText, requiredText } from "@/lib/zod-helpers";

export const SpaceSchema = z.object({
  title: requiredText(80, "Name"),
  description: optionalText(500, "Description"),
  icon: z.enum(SPACE_ICON_NAMES, { error: "Please choose an icon." }),
  color: z.enum(SPACE_COLOR_NAMES, { error: "Please choose a colour." }),
});
export type SpaceInput = z.infer<typeof SpaceSchema>;
export const SPACE_FIELDS = ["title", "description", "icon", "color"] as const;

export const GoalSchema = z.object({
  title: requiredText(160, "Goal"),
  targetDate: optionalDate("Target date"),
});
export type GoalInput = z.infer<typeof GoalSchema>;
export const GOAL_FIELDS = ["title", "targetDate"] as const;

export const GOAL_STATUSES = ["OPEN", "DONE", "DROPPED"] as const;
export const GoalStatusSchema = z.enum(GOAL_STATUSES);
