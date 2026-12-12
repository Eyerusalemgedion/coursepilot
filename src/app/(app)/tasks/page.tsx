import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { listCourses } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { TaskForm } from "@/modules/tasks/task-form";
import { TaskList } from "@/modules/tasks/task-list";
import { listCompletedTasks, listOpenTasks } from "@/modules/tasks/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Tasks" };

const COMPLETED_SHOWN = 20;

export default async function TasksPage() {
  const user = await requireUser();
  const [open, completed, courses, profile] = await Promise.all([
    listOpenTasks(user.id),
    listCompletedTasks(user.id, { limit: COMPLETED_SHOWN }),
    listCourses(user.id),
    getProfile(user.id),
  ]);
  const now = new Date();

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
          <p className="mt-1 text-sm text-muted-foreground">To-dos, study sessions and events. Assignments and exams live on their courses.</p>
        </div>
        <Link href="/tasks/calendar" className={buttonStyles.secondary}>
          <CalendarDays className="size-4" />
          Calendar
        </Link>
      </header>

      <Card title="Add a to-do, study session or event">
        <TaskForm timeZone={profile.timezone} courses={courses.map((c) => ({ id: c.id, title: c.title }))} />
      </Card>

      <section aria-labelledby="open-heading" className="space-y-3">
        <h2 id="open-heading" className="text-lg font-semibold">To do</h2>
        {open.length === 0 ? (
          <EmptyState illustration="tasks" message="Nothing to do. Add a to-do or plan a study session above." />
        ) : (
          <TaskList tasks={open} timeZone={profile.timezone} now={now} returnTo="/tasks" />
        )}
      </section>

      {completed.length > 0 && (
        <details className="rounded-lg border border-border bg-surface p-3">
          <summary className="cursor-pointer text-sm font-medium">
            Done ({completed.length === COMPLETED_SHOWN ? `latest ${COMPLETED_SHOWN}` : completed.length})
          </summary>
          <div className="mt-3">
            <TaskList tasks={completed} timeZone={profile.timezone} now={now} returnTo="/tasks" />
          </div>
        </details>
      )}
    </div>
  );
}
