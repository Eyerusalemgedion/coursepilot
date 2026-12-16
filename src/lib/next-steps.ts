import { daysUntil, describeDue, describeWhen, formatDateOnly } from "@/lib/dates";

// Dashboard "Next steps" (A6, ADR-047): up to three things to do next, picked
// by fixed rules from the student's own records. No AI, nothing invented:
// every step says which record it comes from and why it was picked. Pure, so
// the rules are tested on their own.

export const MAX_NEXT_STEPS = 3;
/** Deadlines this close (or overdue by at most OVERDUE_DAYS) count as next steps. */
export const DEADLINE_DAYS = 7;
export const OVERDUE_DAYS = 14;
/** An exam this close makes its course's topics that need practice go first. */
export const EXAM_PRACTICE_DAYS = 14;

export type StepKind = "deadline" | "practice" | "question" | "continue" | "goal";

export type NextStep = {
  kind: StepKind;
  /** What to do, in a few words. */
  title: string;
  /** Why it was picked, from the record's own dates and fields. */
  reason: string;
  href: string;
  action: string;
};

type Course = { id: string; title: string; code: string | null } | null;
export type NextStepsInput = {
  now: Date;
  timeZone: string;
  /** Today in the student's time zone, as a date at UTC midnight. */
  today: Date;
  assignments: { id: string; title: string; dueAt: Date | null; course: Course }[];
  assessments: { id: string; title: string; kind: string; scheduledAt: Date | null; course: Course }[];
  tasks: { id: string; title: string; kind: string; dueAt: Date | null }[];
  practice: {
    id: string;
    name: string;
    reason: "needs-review" | "not-practiced";
    understandingUpdatedAt: Date;
    course: { id: string } | null;
    learningSpace: { id: string; title: string } | null;
    lastPracticed: { occurredAt: Date } | null;
  }[];
  questions: { id: string; title: string; confusedBy: string | null; occurredAt: Date }[];
  continues: { id: string; title: string; nextSteps: string | null; occurredAt: Date }[];
  goals: { id: string; title: string; targetDate: Date | null; learningSpace: { id: string; title: string } }[];
};

const KIND_LABELS: Record<string, string> = { EXAM: "Exam", QUIZ: "Quiz", PROJECT: "Project", OTHER: "Assessment" };
const courseLabel = (c: Course) => (c ? (c.code ?? c.title) : null);
const clip = (s: string, n = 120) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
/** "Dec 3" in the student's time zone. */
const shortDate = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(d);

function nextDeadline(input: NextStepsInput): NextStep | null {
  const { now, timeZone } = input;
  const inWindow = (d: Date | null): d is Date => {
    if (!d) return false;
    const days = daysUntil(d, now, timeZone);
    return days <= DEADLINE_DAYS && days >= -OVERDUE_DAYS;
  };
  const options: (NextStep & { at: number })[] = [];
  for (const a of input.assignments) {
    if (!inWindow(a.dueAt)) continue;
    const course = courseLabel(a.course);
    options.push({
      kind: "deadline",
      title: `Finish ${a.title}`,
      reason: `${describeDue(a.dueAt, now, timeZone)}${course ? ` · ${course}` : ""}, and not marked submitted.`,
      href: a.course ? `/academic/courses/${a.course.id}` : "/academic/deadlines",
      action: "Open the course",
      at: a.dueAt.getTime(),
    });
  }
  for (const e of input.assessments) {
    if (!e.scheduledAt || e.scheduledAt < now || !inWindow(e.scheduledAt)) continue;
    const course = courseLabel(e.course);
    options.push({
      kind: "deadline",
      title: `Prepare for ${e.title}`,
      reason: `${KIND_LABELS[e.kind] ?? "Assessment"}${course ? ` for ${course}` : ""}: ${describeWhen(e.scheduledAt, now, timeZone).toLowerCase()}.`,
      href: e.course ? `/academic/courses/${e.course.id}` : "/academic/deadlines",
      action: "Open the course",
      at: e.scheduledAt.getTime(),
    });
  }
  for (const t of input.tasks) {
    if (t.kind !== "TASK" || !inWindow(t.dueAt)) continue;
    options.push({ kind: "deadline", title: t.title, reason: `${describeDue(t.dueAt, now, timeZone)}, and not done yet.`, href: "/tasks", action: "Open tasks", at: t.dueAt.getTime() });
  }
  // Overdue first (the oldest), then the soonest.
  options.sort((a, b) => a.at - b.at);
  if (!options[0]) return null;
  const { kind, title, reason, href, action } = options[0];
  return { kind, title, reason, href, action };
}

function practiceStep(input: NextStepsInput): NextStep | null {
  const { now, timeZone } = input;
  // A topic in the course of an exam within two weeks goes first.
  const exam = input.assessments
    .filter((e) => e.course && e.scheduledAt && e.scheduledAt >= now && daysUntil(e.scheduledAt, now, timeZone) <= EXAM_PRACTICE_DAYS)
    .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())[0];
  const forExam = exam ? input.practice.find((t) => t.course?.id === exam.course!.id) : undefined;
  const topic = forExam ?? input.practice[0];
  if (!topic) return null;
  const why =
    topic.reason === "needs-review"
      ? `You marked it “Needs review” on ${shortDate(topic.understandingUpdatedAt, timeZone)}.`
      : `“Studying” since ${shortDate(topic.understandingUpdatedAt, timeZone)}, ${
          topic.lastPracticed ? `last practised ${shortDate(topic.lastPracticed.occurredAt, timeZone)}.` : "with no practice recorded yet."
        }`;
  const examNote = forExam && exam ? ` Your ${courseLabel(exam.course)} ${(KIND_LABELS[exam.kind] ?? "assessment").toLowerCase()} is ${describeWhen(exam.scheduledAt!, now, timeZone).toLowerCase()}.` : "";
  return {
    kind: "practice",
    title: `Practise ${topic.name}`,
    reason: `${why}${examNote}`,
    href: `/journal/new?type=PRACTICED&topic=${topic.id}`,
    action: "Record practice",
  };
}

/** The steps to show, in a fixed order: one urgent deadline, then practice, an open question, a next step you wrote, a goal. */
export function pickNextSteps(input: NextStepsInput): NextStep[] {
  const { timeZone } = input;
  const steps: (NextStep | null)[] = [nextDeadline(input), practiceStep(input)];

  const q = input.questions[0];
  steps.push(
    q
      ? {
          kind: "question",
          title: `Clear up: ${clip(q.confusedBy ?? q.title, 80)}`,
          reason: `You wrote this confused you in “${clip(q.title, 60)}” on ${shortDate(q.occurredAt, timeZone)}, and it isn't marked resolved.`,
          href: `/journal/${q.id}`,
          action: "Open the entry",
        }
      : null,
  );

  const c = input.continues[0];
  steps.push(
    c
      ? {
          kind: "continue",
          title: clip(c.nextSteps ?? `Continue ${c.title}`, 80),
          reason: `The next step you wrote in “${clip(c.title, 60)}” on ${shortDate(c.occurredAt, timeZone)}.`,
          href: `/journal/new?continue=${c.id}`,
          action: "Continue",
        }
      : null,
  );

  const g = input.goals.find((x) => x.targetDate);
  if (g?.targetDate) {
    const days = Math.round((g.targetDate.getTime() - input.today.getTime()) / 86_400_000);
    const when = days < 0 ? `was ${formatDateOnly(g.targetDate)}` : days === 0 ? "is today" : days === 1 ? "is tomorrow" : `is in ${days} days`;
    steps.push({ kind: "goal", title: g.title, reason: `Goal in ${g.learningSpace.title}; its target date ${when}.`, href: `/learn/${g.learningSpace.id}`, action: "Open the space" });
  }

  return steps.filter((s): s is NextStep => s !== null).slice(0, MAX_NEXT_STEPS);
}
