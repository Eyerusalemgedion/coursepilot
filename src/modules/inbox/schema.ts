import * as z from "zod";
import { optionalDate, optionalText, optionalUrl, requiredId, requiredText } from "@/lib/zod-helpers";

export const CATEGORIES = [
  "GENERAL",
  "DEPARTMENT",
  "COURSE",
  "ASSIGNMENT",
  "EXAMINATION",
  "TIMETABLE",
  "MATERIAL",
  "ADMINISTRATIVE",
  "EVENT",
  "DEADLINE",
] as const;
export type InboxCategory = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<InboxCategory, string> = {
  GENERAL: "General",
  DEPARTMENT: "Department",
  COURSE: "Course",
  ASSIGNMENT: "Assignment",
  EXAMINATION: "Exam",
  TIMETABLE: "Timetable",
  MATERIAL: "Learning material",
  ADMINISTRATIVE: "Administrative",
  EVENT: "Event",
  DEADLINE: "Deadline",
};

export const RELEVANCES = ["RELEVANT", "NOT_RELEVANT", "NEEDS_REVIEW"] as const;
export type Relevance = (typeof RELEVANCES)[number];

export const VIEWS = ["for-me", "review", "all", "saved"] as const;
export type InboxView = (typeof VIEWS)[number];

export const VIEW_LABELS: Record<InboxView, string> = {
  "for-me": "For me",
  review: "Needs review",
  all: "All",
  saved: "Saved",
};

export const TEXT_MAX = 10_000;

export const PasteSchema = z.object({
  text: requiredText(TEXT_MAX, "Announcement text"),
  sourceLabel: optionalText(100, "Where it came from"),
  originalUrl: optionalUrl("Link to the original"),
  postedOn: optionalDate("Date posted"),
});
export type PasteInput = z.infer<typeof PasteSchema>;
export const PASTE_FIELDS = ["text", "sourceLabel", "originalUrl", "postedOn"] as const;

export const ListFilterSchema = z.object({
  view: z.enum(VIEWS).catch("for-me"),
  category: z.enum(CATEGORIES).optional().catch(undefined),
  course: z.string().trim().max(64).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  unread: z
    .enum(["1"])
    .optional()
    .catch(undefined)
    .transform((v) => v === "1"),
});
export type ListFilter = z.infer<typeof ListFilterSchema>;

export const IdSchema = z.object({ id: requiredId });
export const FlagSchema = z.object({ id: requiredId, on: z.enum(["true", "false"]).transform((v) => v === "true") });
export const RelevanceSchema = z.object({ id: requiredId, relevance: z.enum(["RELEVANT", "NOT_RELEVANT"]) });
export const CategorySchema = z.object({ id: requiredId, category: z.enum(CATEGORIES, { error: "Please choose a category." }) });
export const CourseLinkSchema = z.object({ id: requiredId, courseId: requiredId });
