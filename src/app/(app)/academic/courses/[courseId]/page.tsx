import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { AssignmentForm } from "@/modules/assignments/assignment-form";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { deleteCourseAction } from "@/modules/courses/actions";
import { COURSE_STATUS_LABELS } from "@/modules/courses/schema";
import { getCourse } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/academic/courses/[courseId]">): Promise<Metadata> {
  const user = await requireUser();
  const course = await getCourse(user.id, (await params).courseId);
  return { title: course?.title ?? "Course not found" };
}

export default async function CoursePage({ params }: PageProps<"/academic/courses/[courseId]">) {
  const user = await requireUser();
  const { courseId } = await params;
  const [course, profile] = await Promise.all([getCourse(user.id, courseId), getProfile(user.id)]);
  // Another user's course looks exactly like one that doesn't exist.
  if (!course) notFound();

  const now = new Date();
  const pending = course.assignments.filter((a) => a.status !== "SUBMITTED");
  const submitted = course.assignments.filter((a) => a.status === "SUBMITTED");
  const returnTo = `/academic/courses/${course.id}`;

  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: course.title }]} />
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
              {course.title}
              <Badge>{COURSE_STATUS_LABELS[course.status]}</Badge>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[course.code, course.term?.name ?? "No term", course.credits !== null ? `${course.credits} credits` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {course.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-sm">{course.description}</p>}
          </div>
          <div className="flex gap-2">
            <Link href={`/academic/courses/${course.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit course
            </Link>
            <ConfirmSubmit
              action={deleteCourseAction}
              fields={{ id: course.id }}
              confirmMessage={`Delete "${course.title}" and all of its assignments? This cannot be undone.`}
              className={`${buttonStyles.secondary} hover:text-danger`}
            >
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </header>
      </div>

      <section aria-labelledby="assignments-heading" className="space-y-3">
        <h2 id="assignments-heading" className="text-lg font-semibold">Assignments</h2>
        {pending.length === 0 ? (
          <EmptyState message={submitted.length ? "Everything is submitted. Nice work." : "No assignments yet. Add one below."} />
        ) : (
          <AssignmentList assignments={pending} timeZone={profile.timezone} now={now} returnTo={returnTo} />
        )}
        {submitted.length > 0 && (
          <details className="rounded-lg border border-border bg-surface p-3">
            <summary className="cursor-pointer text-sm font-medium">Submitted ({submitted.length})</summary>
            <div className="mt-3">
              <AssignmentList assignments={submitted} timeZone={profile.timezone} now={now} returnTo={returnTo} />
            </div>
          </details>
        )}
        <Card title="Add an assignment">
          <AssignmentForm
            timeZone={profile.timezone}
            initial={{ courseId: course.id, title: "", description: "", dueAt: "", status: "NOT_STARTED", weight: "" }}
          />
        </Card>
      </section>
    </div>
  );
}
