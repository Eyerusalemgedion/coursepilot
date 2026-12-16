import "server-only";
import { todayDateOnly } from "@/lib/dates";
import { pickNextSteps, type NextStep } from "@/lib/next-steps";
import { listUpcomingAssessments } from "@/modules/assessments/service";
import { listPendingAssignments } from "@/modules/assignments/service";
import { continueLearning, listQuestions, needsPractice } from "@/modules/journal/questions";
import { goalsDueSoon } from "@/modules/learning/dashboard";
import { listOpenTasks } from "@/modules/tasks/service";

// Dashboard "Next steps" (A6, ADR-047): reads the student's own records
// through the existing services (each filters by userId) and lets the pure
// rules in src/lib/next-steps.ts pick up to three. No AI request is made.

export async function getNextSteps(userId: string, timeZone: string, now = new Date()): Promise<NextStep[]> {
  const today = todayDateOnly(now, timeZone);
  const [assignments, assessments, tasks, practice, questions, continues, goals] = await Promise.all([
    listPendingAssignments(userId, { limit: 20 }),
    listUpcomingAssessments(userId, { now, limit: 10 }),
    listOpenTasks(userId, { limit: 20, excludeDroppedCourses: true }),
    needsPractice(userId, now, 20),
    listQuestions(userId, "open", 1),
    continueLearning(userId, 1),
    goalsDueSoon(userId, today, 1),
  ]);
  return pickNextSteps({
    now,
    timeZone,
    today,
    assignments,
    assessments,
    tasks,
    practice,
    questions: questions.items,
    continues,
    goals: goals.goals,
  });
}
