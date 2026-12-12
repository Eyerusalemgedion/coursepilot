import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EmptyState } from "@/components/ui/empty-state";
import { AssessmentList } from "@/modules/assessments/assessment-list";
import { listUpcomingAssessments } from "@/modules/assessments/service";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { listPendingAssignments } from "@/modules/assignments/service";
import { getProfile } from "@/modules/profile/service";
import Link from "next/link";
import { formatDateOnly } from "@/lib/dates";
import { formatMoney } from "@/lib/fees";
import { FeeStatusBadge } from "@/modules/fees/parts";
import { listFeeDeadlines } from "@/modules/fees/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Deadlines" };

export default async function DeadlinesPage() {
  const user = await requireUser();
  const now = new Date();
  const [assignments, exams, profile, fees] = await Promise.all([
    listPendingAssignments(user.id),
    listUpcomingAssessments(user.id, { now }),
    getProfile(user.id),
    listFeeDeadlines(user.id, now),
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
        <EmptyState illustration="done" message="No pending assignments. Assignments you add to a course will be listed here until you submit them." actionLabel="Go to your courses" actionHref="/academic" />
      ) : (
        <AssignmentList assignments={assignments} timeZone={profile.timezone} now={now} returnTo="/academic/deadlines" />
      )}
      </section>
      {fees.length > 0 && (
        <section aria-labelledby="fees-heading" className="space-y-3">
          <h2 id="fees-heading" className="text-lg font-semibold">Fees still to pay</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {fees.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={`/fees/${f.id}`} className="font-medium hover:underline">{f.label}</Link>
                  <FeeStatusBadge status={f.summary.status} />
                </span>
                <span className="text-muted-foreground">
                  Due {formatDateOnly(f.dueDate!)} · <span className="tabular-nums">{formatMoney(f.summary.balanceCents, f.currency)}</span> left
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
