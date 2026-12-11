import "server-only";
import { db } from "@/server/db";
import type { ReminderInput, ReminderTarget } from "./schema";

// In-app reminders (ADR-018). Each reminder points at exactly one of the
// user's assignments, exams or tasks; the service checks the target is theirs.

const targetInclude = {
  assignment: { select: { id: true, title: true, dueAt: true, course: { select: { id: true, title: true } } } },
  assessment: { select: { id: true, title: true, scheduledAt: true, course: { select: { id: true, title: true } } } },
  task: { select: { id: true, title: true, dueAt: true } },
} as const;

type Row = Awaited<ReturnType<typeof findRows>>[number];
function findRows(where: object, orderBy: object = { remindAt: "asc" }) {
  return db.reminder.findMany({ where, orderBy, include: targetInclude });
}

export type ReminderView = {
  id: string;
  remindAt: Date;
  kind: "Assignment" | "Exam or quiz" | "Task";
  title: string;
  /** When the item itself is due or happens, if it has a date. */
  itemAt: Date | null;
  course: string | null;
  href: string;
};

function toView(r: Row): ReminderView {
  if (r.assignment) {
    return { id: r.id, remindAt: r.remindAt, kind: "Assignment", title: r.assignment.title, itemAt: r.assignment.dueAt, course: r.assignment.course.title, href: `/academic/courses/${r.assignment.course.id}` };
  }
  if (r.assessment) {
    return { id: r.id, remindAt: r.remindAt, kind: "Exam or quiz", title: r.assessment.title, itemAt: r.assessment.scheduledAt, course: r.assessment.course.title, href: `/academic/assessments/${r.assessment.id}/edit` };
  }
  return { id: r.id, remindAt: r.remindAt, kind: "Task", title: r.task!.title, itemAt: r.task!.dueAt, course: null, href: "/tasks" };
}

/** Reminders whose time has come and that the user hasn't dismissed. */
export async function listDueReminders(userId: string, now: Date) {
  return (await findRows({ userId, dismissedAt: null, remindAt: { lte: now } })).map(toView);
}

export async function countDueReminders(userId: string, now: Date) {
  return db.reminder.count({ where: { userId, dismissedAt: null, remindAt: { lte: now } } });
}

export async function listUpcomingReminders(userId: string, now: Date) {
  return (await findRows({ userId, dismissedAt: null, remindAt: { gt: now } })).map(toView);
}

const targetKey = { assignment: "assignmentId", assessment: "assessmentId", task: "taskId" } as const;

/** Reminders set on one item, for the panel on that item's page. */
export async function listRemindersFor(userId: string, target: ReminderTarget, targetId: string) {
  return db.reminder.findMany({
    where: { userId, [targetKey[target]]: targetId, dismissedAt: null },
    orderBy: { remindAt: "asc" },
    select: { id: true, remindAt: true },
  });
}

/** The item's own date, or null if it has none; undefined if it isn't the user's. */
async function targetDate(userId: string, target: ReminderTarget, id: string): Promise<Date | null | undefined> {
  if (target === "assignment") return (await db.assignment.findFirst({ where: { id, userId }, select: { dueAt: true } }))?.dueAt;
  if (target === "assessment") return (await db.assessment.findFirst({ where: { id, userId }, select: { scheduledAt: true } }))?.scheduledAt;
  return (await db.task.findFirst({ where: { id, userId }, select: { dueAt: true } }))?.dueAt;
}

export type CreateReminderResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "no-date" | "in-past" };

export async function createReminder(userId: string, input: ReminderInput, now = new Date()): Promise<CreateReminderResult> {
  const date = await targetDate(userId, input.targetType, input.targetId);
  if (date === undefined) return { ok: false, reason: "not-found" };
  let remindAt: Date;
  if (input.offsetMinutes !== null) {
    if (date === null) return { ok: false, reason: "no-date" };
    remindAt = new Date(date.getTime() - input.offsetMinutes * 60_000);
  } else {
    remindAt = input.at!;
  }
  if (remindAt.getTime() <= now.getTime()) return { ok: false, reason: "in-past" };
  const row = await db.reminder.create({ data: { userId, remindAt, [targetKey[input.targetType]]: input.targetId } });
  return { ok: true, id: row.id };
}

export async function dismissReminder(userId: string, id: string, now = new Date()): Promise<boolean> {
  const { count } = await db.reminder.updateMany({ where: { id, userId }, data: { dismissedAt: now } });
  return count === 1;
}

export async function snoozeReminder(userId: string, id: string, minutes: number, now = new Date()): Promise<boolean> {
  const { count } = await db.reminder.updateMany({
    where: { id, userId },
    data: { remindAt: new Date(now.getTime() + minutes * 60_000), dismissedAt: null },
  });
  return count === 1;
}

export async function deleteReminder(userId: string, id: string): Promise<boolean> {
  const { count } = await db.reminder.deleteMany({ where: { id, userId } });
  return count === 1;
}
