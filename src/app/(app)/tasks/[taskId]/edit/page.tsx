import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { toDateTimeLocalValue } from "@/lib/dates";
import { listCourses } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { TaskForm } from "@/modules/tasks/task-form";
import { getTask } from "@/modules/tasks/service";
import { ReminderPanel } from "@/modules/reminders/reminder-panel";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit task" };

export default async function EditTaskPage({ params }: PageProps<"/tasks/[taskId]/edit">) {
  const user = await requireUser();
  const { taskId } = await params;
  const [task, courses, profile] = await Promise.all([getTask(user.id, taskId), listCourses(user.id), getProfile(user.id)]);
  if (!task) notFound();

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Tasks", href: "/tasks" }, { label: `Edit ${task.title}` }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit</h1>
      <TaskForm
        id={task.id}
        timeZone={profile.timezone}
        courses={courses.map((c) => ({ id: c.id, title: c.title }))}
        initial={{
          title: task.title,
          notes: task.notes ?? "",
          kind: task.kind,
          dueAt: task.dueAt ? toDateTimeLocalValue(task.dueAt, profile.timezone) : "",
          durationMinutes: task.durationMinutes === null ? "" : String(task.durationMinutes),
          courseId: task.courseId ?? "",
        }}
      />
      <div className="mt-8">
        <ReminderPanel userId={user.id} targetType="task" targetId={task.id} itemAt={task.dueAt} timeZone={profile.timezone} returnTo={`/tasks/${task.id}/edit`} />
      </div>
    </div>
  );
}
