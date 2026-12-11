import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EmptyState } from "@/components/ui/empty-state";
import { AssessmentList } from "@/modules/assessments/assessment-list";
import { listUpcomingAssessments } from "@/modules/assessments/service";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { listPendingAssignments } from "@/modules/assignments/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Deadlines" };

export default async function DeadlinesPage() {
  const user = await requireUser();
  const now = new Date();
  const [assignments, exams, profile] = await Promise.all([
    listPendingAssignments(user.id),
    listUpcomingAssessments(user.id, { now }),
    getProfile(user.id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Deadlines" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Deadlines</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What is coming up across your courses, soonest first. Times are in {profile.timezone.replaceAll("_", " ")}.
        </p>
      </div>
      <section aria-labelledby="exams-heading" className="space-y-3">
        <h2 id="exams-heading" className="text-lg font-semibold">Upcoming exams and quizzes</h2>
        {exams.length === 0 ? (
          <EmptyState message="No upcoming exams or quizzes. Add them on a course page with a date to see them here." />
        ) : (
          <AssessmentList assessments={exams} timeZone={profile.timezone} now={now} editable />
        )}
      </section>
      <section aria-labelledby="assignments-heading" className="space-y-3">
      <h2 id="assignments-heading" className="text-lg font-semibold">Assignments not yet submitted</h2>
      {assignments.length === 0 ? (
        <EmptyState message="No pending assignments. Assignments you add to a course will be listed here until you submit them." actionLabel="Go to your courses" actionHref="/academic" />
      ) : (
        <AssignmentList assignments={assignments} timeZone={profile.timezone} now={now} returnTo="/academic/deadlines" />
      )}
      </section>
    </div>
  );
}
