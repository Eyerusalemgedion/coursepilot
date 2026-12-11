import "server-only";
import { toDateOnlyValue, toDateTimeLocalValue } from "@/lib/dates";
import { feeSummary } from "@/lib/fees";
import { db } from "@/server/db";

// The calendar has no table of its own: it reads the user's assignments,
// exams, tasks and term dates for a time range and merges them.

export type CalendarItemType = "assignment" | "assessment" | "task" | "term" | "fee";

export type CalendarItem = {
  key: string;
  type: CalendarItemType;
  title: string;
  /** Calendar day in the user's time zone, "YYYY-MM-DD". */
  day: string;
  /** null for all-day items (term start/end). */
  at: Date | null;
  href: string;
  course: string | null;
  done: boolean;
};

const courseLabel = (c: { title: string; code: string | null } | null) => (c ? (c.code ?? c.title) : null);

export async function getCalendarItems(userId: string, range: { from: Date; to: Date }, timeZone: string): Promise<CalendarItem[]> {
  const inRange = { gte: range.from, lt: range.to };
  // Term dates are calendar dates; widen by a day each side, then filter by day string.
  const fromDay = toDateTimeLocalValue(range.from, timeZone).slice(0, 10);
  const toDay = toDateTimeLocalValue(new Date(range.to.getTime() - 1), timeZone).slice(0, 10);
  const termWindow = { gte: new Date(`${fromDay}T00:00:00Z`), lte: new Date(`${toDay}T00:00:00Z`) };
  const course = { select: { title: true, code: true } } as const;
  const notDropped = { status: { not: "DROPPED" as const } };

  const [assignments, assessments, tasks, terms, fees] = await Promise.all([
    // Items of dropped courses stay on the course page but leave the calendar (ADR-029).
    db.assignment.findMany({ where: { userId, dueAt: inRange, course: notDropped }, include: { course } }),
    db.assessment.findMany({ where: { userId, scheduledAt: inRange, course: notDropped }, include: { course, result: { select: { id: true } } } }),
    db.task.findMany({ where: { userId, dueAt: inRange, OR: [{ courseId: null }, { course: notDropped }] }, include: { course } }),
    db.term.findMany({ where: { userId, OR: [{ startDate: termWindow }, { endDate: termWindow }] } }),
    // Fee due dates (O8a, ADR-031): all-day, "done" once the student's records show it settled.
    db.feeItem.findMany({ where: { userId, dueDate: termWindow }, include: { payments: { select: { kind: true, amount: true } } } }),
  ]);

  const day = (d: Date) => toDateTimeLocalValue(d, timeZone).slice(0, 10);
  const items: CalendarItem[] = [
    ...assignments.map((a) => ({
      key: `assignment-${a.id}`,
      type: "assignment" as const,
      title: a.title,
      day: day(a.dueAt!),
      at: a.dueAt,
      href: `/academic/assignments/${a.id}/edit`,
      course: courseLabel(a.course),
      done: a.status === "SUBMITTED",
    })),
    ...assessments.map((a) => ({
      key: `assessment-${a.id}`,
      type: "assessment" as const,
      title: a.title,
      day: day(a.scheduledAt!),
      at: a.scheduledAt,
      href: `/academic/assessments/${a.id}/edit`,
      course: courseLabel(a.course),
      done: a.result !== null,
    })),
    ...tasks.map((t) => ({
      key: `task-${t.id}`,
      type: "task" as const,
      title: t.title,
      day: day(t.dueAt!),
      at: t.dueAt,
      href: `/tasks/${t.id}/edit`,
      course: courseLabel(t.course),
      done: t.completedAt !== null,
    })),
    ...terms.flatMap((t) =>
      [
        { d: t.startDate, label: `${t.name} starts`, k: "start" },
        { d: t.endDate, label: `${t.name} ends`, k: "end" },
      ]
        .filter(({ d }) => toDateOnlyValue(d) >= fromDay && toDateOnlyValue(d) <= toDay)
        .map(({ d, label, k }) => ({
          key: `term-${t.id}-${k}`,
          type: "term" as const,
          title: label,
          day: toDateOnlyValue(d),
          at: null,
          href: `/academic/terms/${t.id}/edit`,
          course: null,
          done: false,
        })),
    ),
    ...fees.map((f) => ({
      key: `fee-${f.id}`,
      type: "fee" as const,
      title: `${f.label} due`,
      day: toDateOnlyValue(f.dueDate!),
      at: null,
      href: `/fees/${f.id}`,
      course: null,
      done: feeSummary(f, f.payments, f.dueDate!).balanceCents <= 0,
    })),
  ];

  // All-day items first within a day, then by time.
  return items.sort((a, b) => a.day.localeCompare(b.day) || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
}
