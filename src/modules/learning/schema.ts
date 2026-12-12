import * as z from "zod";
import { SPACE_COLOR_NAMES, SPACE_ICON_NAMES, UNDERSTANDING_VALUES } from "@/lib/learning-spaces";
import { optionalDate, optionalId, optionalText, requiredText } from "@/lib/zod-helpers";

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

export const TopicSchema = z.object({
  name: requiredText(120, "Topic"),
  // "" = a top-level topic. The service checks the parent is the user's, in the
  // same space, and itself top-level (one level of subtopics for now).
  parentId: optionalId,
});
export type TopicInput = z.infer<typeof TopicSchema>;
export const TOPIC_FIELDS = ["name", "parentId"] as const;

export const UnderstandingSchema = z.enum(UNDERSTANDING_VALUES, { error: "Please choose a level." });
