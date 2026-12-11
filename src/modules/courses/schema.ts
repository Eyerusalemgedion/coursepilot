import * as z from "zod";
import { optionalDate, optionalDecimal, optionalId, optionalText, requiredDate, requiredId, requiredText } from "@/lib/zod-helpers";

export const COURSE_STATUSES = ["PLANNED", "ACTIVE", "COMPLETED", "DROPPED"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  PLANNED: "Planned",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
};

export const CourseSchema = z.object({
  title: requiredText(150, "Title"),
  code: optionalText(30, "Course code"),
  description: optionalText(2000, "Description"),
  credits: optionalDecimal("Credits", 0, 100),
  status: z.enum(COURSE_STATUSES, { error: "Please choose a status." }),
  termId: optionalId,
});

export type CourseInput = z.infer<typeof CourseSchema>;
export const COURSE_FIELDS = ["title", "code", "description", "credits", "status", "termId"] as const;

/** Only on "Add course": when the student registered for it (defaults to today). */
export const AddedOnSchema = optionalDate("Added on");

/** Drop or re-add: the date it happened at university, and an optional note. */
export const CourseStatusMoveSchema = z.object({
  id: requiredId,
  on: requiredDate("Date"),
  note: optionalText(300, "Note"),
});
export const STATUS_MOVE_FIELDS = ["id", "on", "note"] as const;
