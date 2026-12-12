import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { firstName, formatLongDate, greetingFor, hourInTimeZone } from "@/lib/greeting";
import { AssessmentList } from "@/modules/assessments/assessment-list";
import { listUpcomingAssessments } from "@/modules/assessments/service";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { listPendingAssignments } from "@/modules/assignments/service";
import { getCalendarItems } from "@/modules/calendar/service";
import { courseGradeSummary } from "@/lib/grades";
import { listCourseProgress, listCourses } from "@/modules/courses/service";
import { TaskList } from "@/modules/tasks/task-list";
import { listOpenTasks } from "@/modules/tasks/service";
import { inboxCounts } from "@/modules/inbox/service";
import { getProfile } from "@/modules/profile/service";
import { hideSetupCardAction } from "@/modules/setup/actions";
import { getSetupStatus } from "@/modules/setup/service";
import { SpaceTile } from "@/components/learning/space-icon";
import { GoalProgress } from "@/modules/learning/parts";
import { dashboardSpaces } from "@/modules/learning/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Dashboard" };

// Cards for built modules show the user's real data; every other card shows
// an honest empty state until its module is built (docs/DEVELOPMENT_ROADMAP.md).
// No sample data is ever shown.
const DASHBOARD_LIST_LIMIT = 5;
export default async function DashboardPage() {
  const user = await requireUser();
  const now = new Date();
  const profile = await getProfile(user.id);
  const nextWeek = { from: now, to: new Date(now.getTime() + 7 * 86_400_000) };
  const [activeCourses, pendingAssignments, upcomingExams, openTasks, weekItems, progress, inbox, learning] = await Promise.all([
    listCourses(user.id, { status: "ACTIVE" }),
    listPendingAssignments(user.id, { limit: DASHBOARD_LIST_LIMIT }),
    listUpcomingAssessments(user.id, { now, limit: 3 }),
    listOpenTasks(user.id, { limit: DASHBOARD_LIST_LIMIT, excludeDroppedCourses: true }),
    getCalendarItems(user.id, nextWeek, profile.timezone),
    listCourseProgress(user.id),
    inboxCounts(user.id),
    dashboardSpaces(user.id),
  ]);
  const setup = await getSetupStatus(user.id, now);
  const showSetup = !setup.hidden && !setup.complete;
  const weekCount = weekItems.filter((i) => !i.done).length;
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

      {showSetup && (
        <section aria-labelledby="setup-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id="setup-heading" className="text-base font-semibold">Set up your studies</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {setup.doneCount} of {setup.items.length} done. Optional, and each step takes a minute. It helps the Inbox and your deadlines.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link href="/setup" className={buttonStyles.primary}>
                {setup.doneCount === 0 ? "Start setup" : "Continue setup"}
              </Link>
              <form action={hideSetupCardAction}>
                <button type="submit" className={buttonStyles.ghost}>Hide this</button>
              </form>
            </div>
          </div>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {setup.items.map((item) => (
              <li key={item.step} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${item.done ? "bg-primary text-primary-foreground" : "border border-border"}`}
                >
                  {item.done && <Check className="size-3" />}
                </span>
                <span>
                  <span className="sr-only">{item.done ? "Done: " : "To do: "}</span>
                  <span className="font-medium">{item.label}</span>
                  <span className="block text-xs text-muted-foreground">{item.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Continue learning" description="Pick up where you left off." badge="Phase 4">
          <EmptyState message="Your recent learning sessions will appear here once you start recording them." />
        </Card>
        <Card
          title="Upcoming tasks"
          description="To-dos, study sessions and events."
          action={<Link href="/tasks" className="text-sm font-medium text-primary hover:underline">{openTasks.length > 0 ? "All tasks" : "Add a task"}</Link>}
        >
          {openTasks.length === 0 ? (
            <EmptyState message="Nothing to do. Plan a study session or add a to-do." actionLabel="Open Tasks" actionHref="/tasks" />
          ) : (
            <TaskList tasks={openTasks} timeZone={profile.timezone} now={now} returnTo="/dashboard" />
          )}
        </Card>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="academic-heading" className="space-y-4">
          <h2 id="academic-heading" className="text-lg font-semibold">
            Academic overview
          </h2>
          <Card
            title="Active courses"
            action={activeCourses.length > 0 ? <Link href="/academic" className="text-sm font-medium text-primary hover:underline">All courses</Link> : undefined}
          >
            {activeCourses.length === 0 ? (
              <EmptyState message="No active courses yet. Add the courses you are taking to see them here." actionLabel="Set up the Academic Hub" actionHref="/academic" />
            ) : (
              <ul className="space-y-1">
                {activeCourses.slice(0, DASHBOARD_LIST_LIMIT).map((course) => (
                  <li key={course.id}>
                    <Link href={`/academic/courses/${course.id}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-muted">
                      <span className="font-medium">
                        {course.code ? `${course.code} · ` : ""}
                        {course.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {course._count.assignments === 0 ? "Nothing pending" : `${course._count.assignments} pending`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card
            title="Pending assignments and upcoming exams"
            action={pendingAssignments.length + upcomingExams.length > 0 ? <Link href="/academic/deadlines" className="text-sm font-medium text-primary hover:underline">All deadlines</Link> : undefined}
          >
            {pendingAssignments.length + upcomingExams.length === 0 ? (
              <EmptyState message="Nothing coming up. Add assignments and exams to a course to see them here." />
            ) : (
              <div className="space-y-3">
                {upcomingExams.length > 0 && <AssessmentList assessments={upcomingExams} timeZone={profile.timezone} now={now} />}
                {pendingAssignments.length > 0 && <AssignmentList assignments={pendingAssignments} timeZone={profile.timezone} now={now} />}
              </div>
            )}
          </Card>
          <Card title="Inbox">
            <p className="text-sm">
              {inbox.total === 0
                ? "No announcements yet. Paste one from Telegram, email or Moodle to see whether it concerns you."
                : `${inbox.forMeUnread} new for you · ${inbox.review} to review.`}
            </p>
            <Link href="/inbox" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
              Open the inbox
            </Link>
          </Card>
          <Card title="Academic calendar">
            <p className="text-sm">
              {weekCount === 0
                ? "Nothing scheduled in the next 7 days."
                : `${weekCount} thing${weekCount === 1 ? "" : "s"} scheduled in the next 7 days.`}
            </p>
            <Link href="/tasks/calendar" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
              Open the calendar
            </Link>
          </Card>
          <Card title="Course progress" description="From the work and marks you recorded. Nothing is estimated.">
            {progress.length === 0 ? (
              <EmptyState message="Progress appears here once your active courses have assignments or exam results." />
            ) : (
              <ul className="space-y-3">
                {progress.slice(0, DASHBOARD_LIST_LIMIT).map((c) => {
                  const grade = courseGradeSummary(c.gradeItems);
                  const share = c.assignmentsTotal ? Math.round((c.assignmentsSubmitted / c.assignmentsTotal) * 100) : 0;
                  return (
                    <li key={c.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <Link href={`/academic/courses/${c.id}`} className="font-medium hover:underline">
                          {c.code ? `${c.code} · ` : ""}
                          {c.title}
                        </Link>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {grade ? `Grade so far ${grade.percent}%` : "No marks yet"}
                        </span>
                      </div>
                      {c.assignmentsTotal > 0 ? (
                        <>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {c.assignmentsSubmitted} of {c.assignmentsTotal} assignment{c.assignmentsTotal === 1 ? "" : "s"} submitted
                          </p>
                        </>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">No assignments added</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>

        <section aria-labelledby="personal-heading" className="space-y-4">
          <h2 id="personal-heading" className="text-lg font-semibold">
            Personal learning overview
          </h2>
          <Card
            title="Learning Spaces and goals"
            action={
              learning.total > 0 ? (
                <Link href="/learn" className="text-xs font-medium text-primary hover:underline">
                  {learning.total > learning.spaces.length ? `All ${learning.total} spaces` : "Open"}
                </Link>
              ) : undefined
            }
          >
            {learning.spaces.length === 0 ? (
              <EmptyState message="Create a Learning Space for anything you learn on your own, like Web Development or English." actionLabel="Create a Learning Space" actionHref="/learn/new" />
            ) : (
              <ul className="space-y-3">
                {learning.spaces.map((s) => (
                  <li key={s.id} className="flex items-center gap-3">
                    <SpaceTile icon={s.icon} color={s.color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/learn/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                        {s.title}
                      </Link>
                      <GoalProgress done={s.progress.done} total={s.progress.total} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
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
