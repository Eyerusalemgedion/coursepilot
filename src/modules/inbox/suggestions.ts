import "server-only";
import * as z from "zod";
import type { FieldErrors } from "@/lib/action-result";
import { assessmentSchema } from "@/modules/assessments/schema";
import { createAssessment } from "@/modules/assessments/service";
import { assignmentSchema } from "@/modules/assignments/schema";
import { createAssignment } from "@/modules/assignments/service";
import { taskSchema } from "@/modules/tasks/schema";
import { createTask } from "@/modules/tasks/service";
import { db } from "@/server/db";
import { INBOX_KINDS } from "@/lib/inbox/suggest";

// Accepting or dismissing a suggested action (ADR-025). Accepting goes through
// the same schemas and services as the normal forms, so validation and
// ownership checks are identical to the student typing it in by hand.

export const ADD_AS = ["ASSIGNMENT", "EXAM", "TASK"] as const;
export type AddAs = (typeof ADD_AS)[number];

export const AcceptSchema = z.object({
  id: z.string().trim().min(1).max(64),
  addAs: z.enum(ADD_AS, { error: "Please choose what to add." }),
  title: z.string(),
  courseId: z.string(),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Please enter a date." }),
  time: z.string().trim().regex(/^\d{2}:\d{2}$/, { error: "Please enter a time. The announcement doesn't say, so check it." }),
});
export type AcceptInput = z.infer<typeof AcceptSchema>;

export type AcceptResult =
  | { ok: true; data: { type: "assignment" | "assessment" | "task"; id: string; href: string } }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

const flat = (e: z.ZodError) => z.flattenError(e).fieldErrors as FieldErrors;

export async function acceptSuggestion(userId: string, input: AcceptInput, timeZone: string, now = new Date()): Promise<AcceptResult> {
  // Only the Inbox kinds are accepted here; topic and link suggestions go through src/modules/suggestions.
  const suggestion = await db.suggestedAction.findFirst({ where: { id: input.id, userId, status: "PROPOSED", kind: { in: [...INBOX_KINDS] } }, select: { id: true } });
  if (!suggestion) return { ok: false, error: "That suggestion was not found or was already handled." };
  const when = `${input.date}T${input.time}`;

  let created: { type: "assignment" | "assessment" | "task"; id: string; href: string };
  if (input.addAs === "ASSIGNMENT") {
    const parsed = assignmentSchema(timeZone).safeParse({ courseId: input.courseId, title: input.title, description: "", dueAt: when, status: "NOT_STARTED", weight: "" });
    if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: flat(parsed.error) };
    const r = await createAssignment(userId, parsed.data);
    if (!r.ok) return { ok: false, error: "Please choose one of your courses.", fieldErrors: { courseId: ["Please choose one of your courses."] } };
    created = { type: "assignment", id: r.data.id, href: `/academic/courses/${parsed.data.courseId}` };
  } else if (input.addAs === "EXAM") {
    const parsed = assessmentSchema(timeZone).safeParse({ courseId: input.courseId, title: input.title, kind: "EXAM", scheduledAt: when, location: "", weight: "" });
    if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: flat(parsed.error) };
    const r = await createAssessment(userId, parsed.data);
    if (!r.ok) return { ok: false, error: "Please choose one of your courses.", fieldErrors: { courseId: ["Please choose one of your courses."] } };
    created = { type: "assessment", id: r.data.id, href: `/academic/courses/${parsed.data.courseId}` };
  } else {
    const parsed = taskSchema(timeZone).safeParse({ title: input.title, notes: "", kind: "TASK", dueAt: when, durationMinutes: "", courseId: input.courseId });
    if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: flat(parsed.error) };
    const r = await createTask(userId, parsed.data);
    if (!r.ok) return { ok: false, error: "That course was not found. Please choose another.", fieldErrors: { courseId: ["That course was not found."] } };
    created = { type: "task", id: r.data.id, href: "/tasks" };
  }

  await db.suggestedAction.updateMany({
    where: { id: input.id, userId, status: "PROPOSED" },
    data: { status: "ACCEPTED", decidedAt: now, resultType: created.type, resultId: created.id },
  });
  return { ok: true, data: created };
}

export async function dismissSuggestion(userId: string, id: string, now = new Date()) {
  const { count } = await db.suggestedAction.updateMany({ where: { id, userId, status: "PROPOSED" }, data: { status: "DISMISSED", decidedAt: now } });
  return count === 1;
}
