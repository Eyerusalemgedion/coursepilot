import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EmptyState } from "@/components/ui/empty-state";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { listPendingAssignments } from "@/modules/assignments/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Deadlines" };

export default async function DeadlinesPage() {
  const user = await requireUser();
  const [assignments, profile] = await Promise.all([listPendingAssignments(user.id), getProfile(user.id)]);
  const now = new Date();

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Deadlines" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Deadlines</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every assignment not yet submitted, across your courses, soonest first. Times are in {profile.timezone.replaceAll("_", " ")}.
        </p>
      </div>
      {assignments.length === 0 ? (
        <EmptyState message="Nothing pending. Assignments you add to a course will be listed here until you submit them." actionLabel="Go to your courses" actionHref="/academic" />
      ) : (
        <AssignmentList assignments={assignments} timeZone={profile.timezone} now={now} returnTo="/academic/deadlines" />
      )}
    </div>
  );
}
