import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { firstName, formatLongDate, greetingFor, hourInTimeZone } from "@/lib/greeting";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Dashboard" };

// Every card below shows a real empty state until its module is built
// (see docs/DEVELOPMENT_ROADMAP.md). No sample data is ever shown.
export default async function DashboardPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const now = new Date();
  const name = firstName(profile.displayName ?? user.name);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{formatLongDate(now, profile.timezone)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {greetingFor(hourInTimeZone(now, profile.timezone))}, {name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Your learning, organized. Your progress, remembered.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/library" className={buttonStyles.secondary}>
            Quick Capture
          </Link>
          <Link href="/journal" className={buttonStyles.primary}>
            Record Learning
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Continue learning" description="Pick up where you left off." badge="Phase 4">
          <EmptyState message="Your recent learning sessions will appear here once you start recording them." />
        </Card>
        <Card title="Upcoming tasks" description="What's due next." badge="Phase 2">
          <EmptyState message="Tasks, assignments and exams will appear here once you add them." />
        </Card>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="academic-heading" className="space-y-4">
          <h2 id="academic-heading" className="text-lg font-semibold">
            Academic overview
          </h2>
          <Card title="Active courses" badge="Phase 2">
            <EmptyState message="No courses yet. Add your institution and courses to see them here." actionLabel="Set up the Academic Hub" actionHref="/academic" />
          </Card>
          <Card title="Pending assignments and upcoming exams" badge="Phase 2">
            <EmptyState message="Deadlines from your courses will be listed here." />
          </Card>
          <Card title="Academic calendar" badge="Phase 2">
            <EmptyState message="Your term dates, classes and exams will show on a calendar." actionLabel="Open Tasks & Calendar" actionHref="/tasks" />
          </Card>
          <Card title="Course progress" badge="Phase 2">
            <EmptyState message="Progress is calculated from your recorded work, not estimated." />
          </Card>
        </section>

        <section aria-labelledby="personal-heading" className="space-y-4">
          <h2 id="personal-heading" className="text-lg font-semibold">
            Personal learning overview
          </h2>
          <Card title="Learning Spaces and goals" badge="Phase 3">
            <EmptyState message="Create a Learning Space for anything you learn on your own, like Web Development or English." actionLabel="Explore Learning Spaces" actionHref="/learn" />
          </Card>
          <Card title="Recent activity" badge="Phase 4">
            <EmptyState message="What you study, watch, read and practice will be recorded here." actionLabel="Open the Journal" actionHref="/journal" />
          </Card>
          <Card title="Saved resources" badge="Phase 3">
            <EmptyState message="Files, links and videos you save will appear here." actionLabel="Open the Library" actionHref="/library" />
          </Card>
          <Card title="Topics studied and topics needing practice" badge="Phase 4">
            <EmptyState message="Topics appear as you record learning. CoursePilot never assumes you understand something just because you saved it." />
          </Card>
          <Card title="Recent projects" badge="Phase 4">
            <EmptyState message="Projects you build will be shown here as evidence of your skills." />
          </Card>
        </section>
      </div>

      <Card title="AI recommendations" description="Suggestions based on your own learning records." badge="Phase 5">
        <EmptyState message="Once you have learning records, the AI assistant can suggest what to review or learn next. It will always show which records it used." />
      </Card>
    </div>
  );
}
