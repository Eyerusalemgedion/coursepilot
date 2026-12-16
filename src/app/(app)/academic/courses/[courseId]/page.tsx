import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History, NotebookPen, Pencil } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge, Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { describeChange } from "@/lib/course-history";
import { formatDateOnly, todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { courseGradeSummary } from "@/lib/grades";
import { AssessmentForm } from "@/modules/assessments/assessment-form";
import { AssessmentList } from "@/modules/assessments/assessment-list";
import { AssignmentForm } from "@/modules/assignments/assignment-form";
import { AssignmentList } from "@/modules/assignments/assignment-list";
import { DeleteCourseForm, DropCourseForm, ReaddCourseForm } from "@/modules/courses/course-status-forms";
import { COURSE_STATUS_LABELS } from "@/modules/courses/schema";
import { getCourse, getDropImpact } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { SpaceTile } from "@/components/learning/space-icon";
import { unlinkCourseAction } from "@/modules/learning/actions";
import { listCourseSpaces } from "@/modules/learning/links";
import { TopicOutline } from "@/modules/learning/topic-outline";
import { listTopics } from "@/modules/learning/topics";
import { ResourcesCard } from "@/modules/library/resources-card";
import { listResourcesFor } from "@/modules/library/service";
import { JournalCard } from "@/modules/journal/journal-card";
import { recentActivities } from "@/modules/journal/service";
import { getAIStatus } from "@/modules/ai/service";
import { listSuggestionsFor } from "@/modules/suggestions/service";
import { AISuggestionsCard } from "@/modules/topic-suggestions/ai-suggestions-card";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/academic/courses/[courseId]">): Promise<Metadata> {
  const user = await requireUser();
  const course = await getCourse(user.id, (await params).courseId);
  return { title: course?.title ?? "Course not found" };
}

export default async function CoursePage({ params }: PageProps<"/academic/courses/[courseId]">) {
  const user = await requireUser();
  const { courseId } = await params;
  const [course, profile, impact, topics, spaces, resources, activities, ai, suggestions] = await Promise.all([
    getCourse(user.id, courseId),
    getProfile(user.id),
    getDropImpact(user.id, courseId),
    listTopics(user.id, { kind: "course", id: courseId }),
    listCourseSpaces(user.id, courseId),
    listResourcesFor(user.id, { kind: "course", id: courseId }),
    recentActivities(user.id, { course: courseId }),
    getAIStatus(user.id),
    listSuggestionsFor(user.id, { courseId }),
  ]);
  // Another user's course looks exactly like one that doesn't exist.
  if (!course || !impact) notFound();

  const now = new Date();
  const today = toDateOnlyValue(todayDateOnly(now, profile.timezone));
  const dropped = course.status === "DROPPED" ? course.changes.find((c) => c.kind === "DROPPED") : undefined;
  const pending = course.assignments.filter((a) => a.status !== "SUBMITTED");
  const submitted = course.assignments.filter((a) => a.status === "SUBMITTED");
  const returnTo = `/academic/courses/${course.id}`;
  const grade = courseGradeSummary(
    course.assessments.map((a) => ({ weight: a.weight, score: a.result?.score ?? null, maxScore: a.result?.maxScore ?? null })),
  );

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
          <div className="flex flex-wrap gap-2">
            <Link href={`/journal/new?course=${course.id}`} className={buttonStyles.primary}>
              <NotebookPen className="size-4" />
              Record learning
            </Link>
            <Link href={`/academic/courses/${course.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit course
            </Link>
            <Link href="/academic/courses/history" className={buttonStyles.ghost}>
              <History className="size-4" />
              Course history
            </Link>
          </div>
        </header>
      </div>

      {course.status === "DROPPED" && (
        <section aria-labelledby="dropped-heading" className="rounded-xl border border-border bg-surface p-5">
          <h2 id="dropped-heading" className="text-sm font-semibold">
            {dropped ? `You dropped this course on ${formatDateOnly(dropped.effectiveOn)}` : "You dropped this course"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything below is kept. Its open items don&apos;t appear in your deadlines, dashboard or calendar.
            {dropped?.note ? ` Your note: ${dropped.note}` : ""}
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium">Add this course again</summary>
            <div className="mt-3">
              <ReaddCourseForm courseId={course.id} today={today} />
            </div>
          </details>
        </section>
      )}

      <section aria-labelledby="grade-heading" className="rounded-xl border border-border bg-surface p-5">
        <h2 id="grade-heading" className="text-sm font-semibold">Grade so far</h2>
        {grade ? (
          <>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{grade.percent}%</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {grade.basis === "weighted"
                ? `Weighted average of ${grade.counted} result${grade.counted === 1 ? "" : "s"} covering ${grade.weightCovered}% of the course.`
                : `Plain average of ${grade.counted} result${grade.counted === 1 ? "" : "s"}. Add a weight to every marked exam or quiz to get a weighted grade.`}{" "}
              Only exam and quiz results you entered with a score are counted.
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No marks yet. Enter a result on an exam or quiz below to see your grade so far.</p>
        )}
      </section>

      <section aria-labelledby="assessments-heading" className="space-y-3">
        <h2 id="assessments-heading" className="text-lg font-semibold">Exams and quizzes</h2>
        {course.assessments.length === 0 ? (
          <EmptyState message="No exams or quizzes yet. Add one below, then enter your result when you get it back." />
        ) : (
          <AssessmentList assessments={course.assessments} timeZone={profile.timezone} now={now} editable />
        )}
        <Card title="Add an exam or quiz">
          <AssessmentForm
            timeZone={profile.timezone}
            initial={{ courseId: course.id, title: "", kind: "EXAM", scheduledAt: "", location: "", weight: "" }}
          />
        </Card>
      </section>

      <section aria-labelledby="assignments-heading" className="space-y-3">
        <h2 id="assignments-heading" className="text-lg font-semibold">Assignments</h2>
        {pending.length === 0 ? (
          <EmptyState illustration={submitted.length ? "done" : undefined} message={submitted.length ? "Everything is submitted. Nice work." : "No assignments yet. Add one below."} />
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

      <section aria-labelledby="learning-heading" className="space-y-3">
        <h2 id="learning-heading" className="text-lg font-semibold">Topics, resources and Learning Spaces</h2>
        <TopicOutline
          scope={{ kind: "course", id: course.id }}
          topics={topics}
          description="What this course covers. Set how well you understand each topic; CoursePilot never changes it for you."
          emptyMessage='No topics yet. Add the course&apos;s main units, like "Sorting" or "Linked lists", then subtopics under them.'
        />
        {ai.configured && (
          <AISuggestionsCard mode="topics" scope={{ kind: "course", id: course.id }} aiEnabled={ai.enabled} returnTo={`/academic/courses/${course.id}`} suggestions={suggestions} />
        )}
        <ResourcesCard items={resources} addHref={`/library/new?course=${course.id}`} what="course" />
        <JournalCard items={activities} scope={{ kind: "course", id: course.id }} timeZone={profile.timezone} />
        <Card title="Linked Learning Spaces" description="Your own learning that relates to this course. Link a space from its page.">
          {spaces.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No linked spaces. Open a <Link href="/learn" className="font-medium text-primary hover:underline">Learning Space</Link> and link this course there.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {spaces.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                  <SpaceTile icon={s.icon} color={s.color} size="sm" />
                  <Link href={`/learn/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                    {s.title}
                    {s.archivedAt && <span className="font-normal text-muted-foreground"> · Archived</span>}
                  </Link>
                  <form action={unlinkCourseAction}>
                    <input type="hidden" name="spaceId" value={s.id} />
                    <input type="hidden" name="courseId" value={course.id} />
                    <input type="hidden" name="returnTo" value="course" />
                    <button type="submit" className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground">
                      Unlink<span className="sr-only"> {s.title}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section aria-labelledby="history-heading" className="space-y-3">
        <h2 id="history-heading" className="text-lg font-semibold">History</h2>
        {course.changes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
        ) : (
          <ol className="space-y-2 rounded-xl border border-border bg-surface p-4 text-sm">
            {course.changes.map((c) => (
              <li key={c.id} className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                <span className="shrink-0 tabular-nums text-muted-foreground sm:w-28">{formatDateOnly(c.effectiveOn)}</span>
                <span>
                  {describeChange(c)}
                  {c.note && <span className="text-muted-foreground">: {c.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {course.status !== "DROPPED" && (
        <section aria-labelledby="drop-heading" className="rounded-xl border border-border bg-surface p-5">
          <h2 id="drop-heading" className="text-sm font-semibold">Drop this course</h2>
          <div className="mt-3">
            <DropCourseForm courseId={course.id} today={today} impact={impact} />
          </div>
        </section>
      )}

      <section aria-labelledby="danger-heading" className="rounded-xl border border-danger/40 bg-surface p-5">
        <h2 id="danger-heading" className="text-sm font-semibold text-danger">Danger zone</h2>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium">Delete this course permanently</summary>
          <div className="mt-3">
            <DeleteCourseForm courseId={course.id} title={course.title} />
          </div>
        </details>
      </section>
    </div>
  );
}
