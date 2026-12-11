import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { toDateTimeLocalValue } from "@/lib/dates";
import { AssignmentForm } from "@/modules/assignments/assignment-form";
import { getAssignment } from "@/modules/assignments/service";
import { listCourses } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { ReminderPanel } from "@/modules/reminders/reminder-panel";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit assignment" };

export default async function EditAssignmentPage({ params }: PageProps<"/academic/assignments/[assignmentId]/edit">) {
  const user = await requireUser();
  const { assignmentId } = await params;
  const [assignment, courses, profile] = await Promise.all([
    getAssignment(user.id, assignmentId),
    listCourses(user.id),
    getProfile(user.id),
  ]);
  if (!assignment) notFound();

  const courseHref = `/academic/courses/${assignment.course.id}`;
  return (
    <div className="max-w-2xl">
      <Breadcrumbs
        items={[
          { label: "Academic", href: "/academic" },
          { label: assignment.course.title, href: courseHref },
          { label: `Edit ${assignment.title}` },
        ]}
      />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit assignment</h1>
      <AssignmentForm
        id={assignment.id}
        timeZone={profile.timezone}
        courses={courses.map((c) => ({ id: c.id, title: c.title }))}
        cancelHref={courseHref}
        initial={{
          courseId: assignment.courseId,
          title: assignment.title,
          description: assignment.description ?? "",
          dueAt: assignment.dueAt ? toDateTimeLocalValue(assignment.dueAt, profile.timezone) : "",
          status: assignment.status,
          weight: assignment.weight === null ? "" : String(assignment.weight),
        }}
      />
      <div className="mt-8">
        <ReminderPanel userId={user.id} targetType="assignment" targetId={assignment.id} itemAt={assignment.dueAt} timeZone={profile.timezone} returnTo={`/academic/assignments/${assignment.id}/edit`} />
      </div>
    </div>
  );
}
