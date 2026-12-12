import "server-only";
import { normalizeCourseCode } from "@/lib/inbox/extract";
import { Prisma } from "@/generated/prisma/client";
import { describeCourseEdit, type ChangeDraft, type CourseSnapshot } from "@/lib/course-history";
import { todayDateOnly } from "@/lib/dates";
import { toPlainAssessment } from "@/modules/assessments/service";
import { db } from "@/server/db";
import type { CourseInput, CourseStatus } from "./schema";

// Prisma returns Decimal objects, which can't be passed to Client Components.
// Courses leave this service with `credits` as a plain number.
function toPlain<T extends { credits: Prisma.Decimal | null }>(course: T) {
  return { ...course, credits: course.credits === null ? null : course.credits.toNumber() };
}

/** A course may only be linked to a term the same user owns. */
async function termBelongsToUser(userId: string, termId: string | null) {
  if (termId === null) return true;
  return (await db.term.count({ where: { id: termId, userId } })) === 1;
}

export async function listCourses(userId: string, filter: { status?: CourseStatus } = {}) {
  const courses = await db.course.findMany({
    where: { userId, status: filter.status },
    orderBy: [{ status: "asc" }, { title: "asc" }],
    include: {
      term: { select: { id: true, name: true } },
      _count: { select: { assignments: { where: { status: { not: "SUBMITTED" } } } } },
    },
  });
  return courses.map(toPlain);
}

export async function getCourse(userId: string, id: string) {
  const course = await db.course.findFirst({
    where: { id, userId },
    include: {
      term: { select: { id: true, name: true } },
      assignments: {
        orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      },
      assessments: {
        orderBy: [{ scheduledAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
        include: { result: true },
      },
      changes: { orderBy: [{ effectiveOn: "desc" }, { createdAt: "desc" }] },
    },
  });
  if (!course) return null;
  return {
    ...toPlain(course),
    assignments: course.assignments.map((a) => ({ ...a, weight: a.weight === null ? null : a.weight.toNumber() })),
    assessments: course.assessments.map(toPlainAssessment),
  };
}

// ---- Writes, each recorded in the course's history (ADR-029) ------------------

/** Today's date in the student's time zone, as a DATE value. */
async function studentToday(userId: string, now: Date) {
  const profile = await db.profile.findUnique({ where: { userId }, select: { timezone: true } });
  return todayDateOnly(now, profile?.timezone ?? "UTC");
}

function changeRows(userId: string, courseId: string, effectiveOn: Date, drafts: ChangeDraft[], note: string | null = null) {
  return drafts.map((d) => ({
    userId,
    courseId,
    effectiveOn,
    kind: d.kind,
    fromStatus: d.fromStatus ?? null,
    toStatus: d.toStatus ?? null,
    details: d.details ?? undefined,
    note,
  }));
}

export type CreateCourseResult = { ok: true; id: string } | { ok: false; reason: "term-not-found" };

/** `addedOn` is when the student registered for it; defaults to today. */
export async function createCourse(
  userId: string,
  input: CourseInput,
  options: { addedOn?: Date | null; now?: Date } = {},
): Promise<CreateCourseResult> {
  if (!(await termBelongsToUser(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const addedOn = options.addedOn ?? (await studentToday(userId, options.now ?? new Date()));
  const course = await db.$transaction(async (tx) => {
    const row = await tx.course.create({ data: { ...input, userId } });
    await tx.courseChange.create({ data: { userId, courseId: row.id, kind: "ADDED", effectiveOn: addedOn, toStatus: input.status } });
    return row;
  });
  return { ok: true, id: course.id };
}

/**
 * Adds several courses at once, from the reviewed "Paste your course list"
 * table (O7). All or nothing: if one row fails, none is saved. Each gets the
 * same "Added" history entry as a course added by hand.
 */
export async function createCourses(
  userId: string,
  inputs: CourseInput[],
  options: { addedOn?: Date | null; now?: Date } = {},
): Promise<{ ok: true; ids: string[] } | { ok: false; reason: "term-not-found" }> {
  const termIds = [...new Set(inputs.map((i) => i.termId))];
  for (const termId of termIds) if (!(await termBelongsToUser(userId, termId))) return { ok: false, reason: "term-not-found" };
  const addedOn = options.addedOn ?? (await studentToday(userId, options.now ?? new Date()));
  const ids = await db.$transaction(async (tx) => {
    const out: string[] = [];
    for (const input of inputs) {
      const row = await tx.course.create({ data: { ...input, userId }, select: { id: true } });
      await tx.courseChange.create({ data: { userId, courseId: row.id, kind: "ADDED", effectiveOn: addedOn, toStatus: input.status } });
      out.push(row.id);
    }
    return out;
  });
  return { ok: true, ids };
}

/** Normalized codes of the student's courses that aren't dropped, to flag duplicates in a pasted list. */
export async function existingCourseCodes(userId: string): Promise<Map<string, string>> {
  const rows = await db.course.findMany({ where: { userId, status: { not: "DROPPED" }, code: { not: null } }, select: { code: true, title: true } });
  return new Map(rows.map((r) => [normalizeCourseCode(r.code!), r.title]));
}

export type UpdateCourseResult = { ok: true } | { ok: false; reason: "not-found" | "term-not-found" };

async function snapshot(userId: string, id: string): Promise<CourseSnapshot | null> {
  const c = await db.course.findFirst({ where: { id, userId }, select: { title: true, code: true, credits: true, status: true, term: { select: { name: true } } } });
  return c ? { title: c.title, code: c.code, credits: c.credits?.toString() ?? null, term: c.term?.name ?? null, status: c.status } : null;
}

export async function updateCourse(userId: string, id: string, input: CourseInput, now: Date = new Date()): Promise<UpdateCourseResult> {
  if (!(await termBelongsToUser(userId, input.termId))) return { ok: false, reason: "term-not-found" };
  const before = await snapshot(userId, id);
  if (!before) return { ok: false, reason: "not-found" };
  const termName = input.termId ? ((await db.term.findFirst({ where: { id: input.termId, userId }, select: { name: true } }))?.name ?? null) : null;
  const after: CourseSnapshot = {
    title: input.title,
    code: input.code,
    credits: input.credits === null ? null : new Prisma.Decimal(input.credits).toString(),
    term: termName,
    status: input.status,
  };
  const drafts = describeCourseEdit(before, after);
  const today = await studentToday(userId, now);
  const count = await db.$transaction(async (tx) => {
    const { count } = await tx.course.updateMany({ where: { id, userId }, data: input });
    if (count === 1 && drafts.length > 0) await tx.courseChange.createMany({ data: changeRows(userId, id, today, drafts) });
    if (count === 1 && input.status === "DROPPED" && before.status !== "DROPPED") await dismissCourseReminders(tx, userId, id, now);
    return count;
  });
  return count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

type Tx = Prisma.TransactionClient;

/** Pending reminders on the course's assignments, exams and tasks. Returns how many were dismissed. */
async function dismissCourseReminders(tx: Tx, userId: string, courseId: string, now: Date) {
  const { count } = await tx.reminder.updateMany({
    where: {
      userId,
      dismissedAt: null,
      OR: [{ assignment: { courseId } }, { assessment: { courseId } }, { task: { courseId } }],
    },
    data: { dismissedAt: now },
  });
  return count;
}

/** What dropping would affect, for the confirmation text. Null if the course isn't the user's. */
export async function getDropImpact(userId: string, courseId: string) {
  if ((await db.course.count({ where: { id: courseId, userId } })) !== 1) return null;
  const [openAssignments, assessments, openTasks, reminders] = await Promise.all([
    db.assignment.count({ where: { userId, courseId, status: { not: "SUBMITTED" } } }),
    db.assessment.count({ where: { userId, courseId, result: { is: null } } }),
    db.task.count({ where: { userId, courseId, completedAt: null } }),
    db.reminder.count({
      where: { userId, dismissedAt: null, OR: [{ assignment: { courseId } }, { assessment: { courseId } }, { task: { courseId } }] },
    }),
  ]);
  return { openAssignments, assessments, openTasks, reminders };
}

export type StatusMoveResult = { ok: true; remindersDismissed: number } | { ok: false; reason: "not-found" | "wrong-status" };

/**
 * Drop: the student is no longer enrolled. Nothing is deleted. The course's
 * open items leave upcoming lists (they filter out dropped courses) and its
 * pending reminders are dismissed.
 */
export async function dropCourse(
  userId: string,
  id: string,
  input: { on: Date; note: string | null },
  now: Date = new Date(),
): Promise<StatusMoveResult> {
  const course = await db.course.findFirst({ where: { id, userId }, select: { status: true } });
  if (!course) return { ok: false, reason: "not-found" };
  if (course.status === "DROPPED") return { ok: false, reason: "wrong-status" };
  const dismissed = await db.$transaction(async (tx) => {
    await tx.course.updateMany({ where: { id, userId }, data: { status: "DROPPED" } });
    await tx.courseChange.create({
      data: { userId, courseId: id, kind: "DROPPED", effectiveOn: input.on, fromStatus: course.status, toStatus: "DROPPED", note: input.note },
    });
    return dismissCourseReminders(tx, userId, id, now);
  });
  return { ok: true, remindersDismissed: dismissed };
}

/** Re-add a dropped course as active. Reminders dismissed at the drop stay dismissed. */
export async function readdCourse(userId: string, id: string, input: { on: Date; note: string | null }): Promise<StatusMoveResult> {
  const course = await db.course.findFirst({ where: { id, userId }, select: { status: true } });
  if (!course) return { ok: false, reason: "not-found" };
  if (course.status !== "DROPPED") return { ok: false, reason: "wrong-status" };
  await db.$transaction([
    db.course.updateMany({ where: { id, userId }, data: { status: "ACTIVE" } }),
    db.courseChange.create({
      data: { userId, courseId: id, kind: "READDED", effectiveOn: input.on, fromStatus: "DROPPED", toStatus: "ACTIVE", note: input.note },
    }),
  ]);
  return { ok: true, remindersDismissed: 0 };
}

export type DeleteCourseResult = { ok: true } | { ok: false; reason: "not-found" | "confirmation-mismatch" };

/**
 * Permanent removal: the course, its assignments, exams, results, reminders
 * and history. Only after the student typed the course title (trimmed,
 * case-insensitive). Prefer dropCourse to keep the record.
 */
export async function deleteCourse(userId: string, id: string, typedTitle: string): Promise<DeleteCourseResult> {
  const course = await db.course.findFirst({ where: { id, userId }, select: { title: true } });
  if (!course) return { ok: false, reason: "not-found" };
  if (typedTitle.trim().toLocaleLowerCase() !== course.title.trim().toLocaleLowerCase()) return { ok: false, reason: "confirmation-mismatch" };
  const { count } = await db.course.deleteMany({ where: { id, userId } });
  return count === 1 ? { ok: true } : { ok: false, reason: "not-found" };
}

/** Every course grouped by term (newest term first, then courses with no term), each with its history. */
export async function listCourseHistory(userId: string) {
  const courses = await db.course.findMany({
    where: { userId },
    orderBy: [{ title: "asc" }],
    select: {
      id: true,
      title: true,
      code: true,
      status: true,
      term: { select: { id: true, name: true, startDate: true } },
      changes: { orderBy: [{ effectiveOn: "asc" }, { createdAt: "asc" }] },
    },
  });
  type Group = { termId: string | null; termName: string; startDate: Date | null; courses: typeof courses };
  const groups = new Map<string, Group>();
  for (const c of courses) {
    const key = c.term?.id ?? "none";
    const group = groups.get(key) ?? { termId: c.term?.id ?? null, termName: c.term?.name ?? "No term", startDate: c.term?.startDate ?? null, courses: [] };
    group.courses.push(c);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (!a.startDate) return 1;
    if (!b.startDate) return -1;
    return b.startDate.getTime() - a.startDate.getTime();
  });
}

/**
 * Per active course: how much assigned work is submitted, and the inputs for
 * "grade so far". Only recorded data is used; nothing is estimated.
 */
export async function listCourseProgress(userId: string) {
  const courses = await db.course.findMany({
    where: { userId, status: "ACTIVE" },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      code: true,
      assignments: { select: { status: true } },
      assessments: { select: { weight: true, result: { select: { score: true, maxScore: true } } } },
    },
  });
  const num = (d: { toNumber(): number } | null | undefined) => (d ? d.toNumber() : null);
  return courses.map((c) => ({
    id: c.id,
    title: c.title,
    code: c.code,
    assignmentsTotal: c.assignments.length,
    assignmentsSubmitted: c.assignments.filter((a) => a.status === "SUBMITTED").length,
    gradeItems: c.assessments.map((a) => ({ weight: num(a.weight), score: num(a.result?.score), maxScore: num(a.result?.maxScore) })),
  }));
}
