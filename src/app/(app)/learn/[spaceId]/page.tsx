import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Check, NotebookPen, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { SpaceTile } from "@/components/learning/space-icon";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly, toDateOnlyValue } from "@/lib/dates";
import { archiveSpaceAction, deleteGoalAction, deleteSpaceAction, setGoalStatusAction, unlinkCourseAction } from "@/modules/learning/actions";
import { AddGoalForm, EditGoalForm, LinkCourseForm } from "@/modules/learning/forms";
import { listSpaceCourses } from "@/modules/learning/links";
import { listCourses } from "@/modules/courses/service";
import { COURSE_STATUS_LABELS } from "@/modules/courses/schema";
import { GoalProgress, GoalStatusBadge } from "@/modules/learning/parts";
import { getSpace } from "@/modules/learning/service";
import { TopicOutline } from "@/modules/learning/topic-outline";
import { listTopics } from "@/modules/learning/topics";
import { ResourcesCard } from "@/modules/library/resources-card";
import { listResourcesFor } from "@/modules/library/service";
import { JournalCard } from "@/modules/journal/journal-card";
import { recentActivities } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { getAIStatus } from "@/modules/ai/service";
import { listSuggestionsFor } from "@/modules/suggestions/service";
import { AISuggestionsCard } from "@/modules/topic-suggestions/ai-suggestions-card";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/learn/[spaceId]">): Promise<Metadata> {
  const user = await requireUser();
  const space = await getSpace(user.id, (await params).spaceId);
  return { title: space ? space.title : "Not found" };
}

const small = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground";

function StatusButton({ id, status, label, icon }: { id: string; status: "OPEN" | "DONE" | "DROPPED"; label: string; icon: React.ReactNode }) {
  return (
    <form action={setGoalStatusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={small}>
        {icon}
        {label}
      </button>
    </form>
  );
}

export default async function SpacePage({ params }: PageProps<"/learn/[spaceId]">) {
  const user = await requireUser();
  const spaceId = (await params).spaceId;
  const [space, topics, linked, courses, resources, activities, profile, ai, suggestions] = await Promise.all([
    getSpace(user.id, spaceId),
    listTopics(user.id, { kind: "space", id: spaceId }),
    listSpaceCourses(user.id, spaceId),
    listCourses(user.id),
    listResourcesFor(user.id, { kind: "space", id: spaceId }),
    recentActivities(user.id, { space: spaceId }),
    getProfile(user.id),
    getAIStatus(user.id),
    listSuggestionsFor(user.id, { learningSpaceId: spaceId }),
  ]);
  if (!space) notFound();
  const allTopics = topics.flatMap((t) => [t, ...t.children]);
  const linkedIds = new Set(linked.map((c) => c.id));
  const linkable = courses
    .filter((c) => !linkedIds.has(c.id))
    .map((c) => ({ id: c.id, label: [c.code ? `${c.code} ${c.title}` : c.title, c.status !== "ACTIVE" ? COURSE_STATUS_LABELS[c.status] : null].filter(Boolean).join(" · ") }));
  const archived = space.archivedAt !== null;

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Learning Spaces", href: "/learn" }, { label: space.title }]} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <SpaceTile icon={space.icon} color={space.color} size="lg" />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">{space.title}</h1>
              {space.description && <p className="mt-1 max-w-2xl whitespace-pre-line text-sm text-muted-foreground">{space.description}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Updated {formatDateOnly(space.updatedAt)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            <Link href={`/journal/new?space=${space.id}`} className={buttonStyles.primary}>
              <NotebookPen className="size-4" />
              Record learning
            </Link>
            <Link href={`/learn/${space.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit
            </Link>
            <form action={archiveSpaceAction}>
              <input type="hidden" name="id" value={space.id} />
              <input type="hidden" name="archived" value={archived ? "false" : "true"} />
              <button type="submit" className={buttonStyles.ghost}>
                {archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                {archived ? "Restore" : "Archive"}
              </button>
            </form>
            <ConfirmSubmit
              action={deleteSpaceAction}
              fields={{ id: space.id }}
              confirmMessage={`Delete "${space.title}" with its ${space.goals.length} ${space.goals.length === 1 ? "goal" : "goals"} and ${allTopics.length} ${allTopics.length === 1 ? "topic" : "topics"}? Library entries stay in your Library. This can't be undone. Archive it instead to keep it.`}
              className={`${buttonStyles.ghost} hover:text-danger`}
            >
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </div>
      </div>

      {archived && (
        <p role="status" className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-muted-foreground">
          This space is archived. It is hidden from your list and dashboard; restore it to bring it back.
        </p>
      )}

      <Card title="Goals" description="What you want to reach in this space. Progress counts open and done goals; dropped ones are left out.">
        {space.progress.total > 0 && (
          <div className="mb-4 max-w-sm">
            <GoalProgress done={space.progress.done} total={space.progress.total} />
          </div>
        )}
        {space.goals.length === 0 ? (
          <EmptyState message='No goals yet. Add one below, for example "Build a portfolio site by March".' />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {space.goals.map((g) => (
              <li key={g.id} className="space-y-2 p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={g.status === "OPEN" ? "font-medium" : "text-muted-foreground"}>{g.title}</span>
                      <GoalStatusBadge status={g.status} />
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {g.status === "DONE" && g.completedAt
                        ? `Done ${formatDateOnly(g.completedAt)}`
                        : g.targetDate
                          ? `Target ${formatDateOnly(g.targetDate)}`
                          : "No target date"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {g.status === "OPEN" ? (
                      <>
                        <StatusButton id={g.id} status="DONE" label="Mark done" icon={<Check className="size-3.5" />} />
                        <StatusButton id={g.id} status="DROPPED" label="Drop" icon={<X className="size-3.5" />} />
                      </>
                    ) : (
                      <StatusButton id={g.id} status="OPEN" label="Reopen" icon={<RotateCcw className="size-3.5" />} />
                    )}
                    <ConfirmSubmit action={deleteGoalAction} fields={{ id: g.id }} confirmMessage={`Delete the goal "${g.title}"?`} className={`${small} hover:text-danger`}>
                      <Trash2 className="size-3.5" />
                      <span className="sr-only">Delete goal: {g.title}</span>
                    </ConfirmSubmit>
                  </div>
                </div>
                <details className="group">
                  <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
                    Edit<span className="sr-only"> goal: {g.title}</span>
                  </summary>
                  <div className="mt-3">
                    <EditGoalForm id={g.id} title={g.title} targetDate={g.targetDate ? toDateOnlyValue(g.targetDate) : ""} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Add a goal">
        <AddGoalForm spaceId={space.id} />
      </Card>

      <TopicOutline
        scope={{ kind: "space", id: space.id }}
        topics={topics}
        description="Your outline for this space. Set how well you understand each topic; CoursePilot never changes it for you."
        emptyMessage='No topics yet. Add the main things to learn, like "HTML", "CSS" and "JavaScript", then subtopics under them.'
      />

      {ai.configured && (
        <AISuggestionsCard mode="topics" scope={{ kind: "space", id: space.id }} aiEnabled={ai.enabled} returnTo={`/learn/${space.id}`} suggestions={suggestions} />
      )}

      <Card title="Linked courses" description="Courses this space relates to. Linking changes nothing in either; it lets you move between them.">
        {linked.length > 0 && (
          <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
            {linked.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <Link href={`/academic/courses/${c.id}`} className="min-w-0 truncate text-sm font-medium hover:underline">
                  {c.code ? `${c.code} ${c.title}` : c.title}
                  {c.status !== "ACTIVE" && <span className="font-normal text-muted-foreground"> · {COURSE_STATUS_LABELS[c.status]}</span>}
                </Link>
                <form action={unlinkCourseAction}>
                  <input type="hidden" name="spaceId" value={space.id} />
                  <input type="hidden" name="courseId" value={c.id} />
                  <button type="submit" className={small}>
                    Unlink<span className="sr-only"> {c.title}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You have no courses yet. <Link href="/academic/courses/new" className="font-medium text-primary hover:underline">Add a course</Link> to link it here.
          </p>
        ) : linkable.length === 0 ? (
          <p className="text-sm text-muted-foreground">All your courses are linked.</p>
        ) : (
          <LinkCourseForm spaceId={space.id} courses={linkable} />
        )}
      </Card>

      <ResourcesCard items={resources} addHref={`/library/new?space=${space.id}`} what="space" />
      <JournalCard items={activities} scope={{ kind: "space", id: space.id }} timeZone={profile.timezone} />
    </div>
  );
}
