import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Check, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { SpaceTile } from "@/components/learning/space-icon";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly, toDateOnlyValue } from "@/lib/dates";
import { UNDERSTANDING_LEVELS, type UnderstandingLevel } from "@/lib/learning-spaces";
import { archiveSpaceAction, deleteGoalAction, deleteSpaceAction, deleteTopicAction, setGoalStatusAction } from "@/modules/learning/actions";
import { AddGoalForm, AddTopicForm, EditGoalForm, RenameTopicForm, UnderstandingForm } from "@/modules/learning/forms";
import { GoalProgress, GoalStatusBadge, UnderstandingBadge } from "@/modules/learning/parts";
import { getSpace } from "@/modules/learning/service";
import { listTopics, understandingCounts } from "@/modules/learning/topics";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/learn/[spaceId]">): Promise<Metadata> {
  const user = await requireUser();
  const space = await getSpace(user.id, (await params).spaceId);
  return { title: space ? space.title : "Not found" };
}

const small = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground";

type TopicRow = { id: string; name: string; understanding: UnderstandingLevel };

function TopicItem({ topic, isSub }: { topic: TopicRow; isSub?: boolean }) {
  return (
    <div className="space-y-2 py-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={isSub ? "text-sm" : "font-medium"}>{topic.name}</span>
          <UnderstandingBadge level={topic.understanding} />
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <UnderstandingForm key={`${topic.id}-${topic.understanding}`} id={topic.id} name={topic.name} value={topic.understanding} />
          <ConfirmSubmit
            action={deleteTopicAction}
            fields={{ id: topic.id }}
            confirmMessage={isSub ? `Delete the subtopic "${topic.name}"?` : `Delete "${topic.name}" and its subtopics?`}
            className={`${small} hover:text-danger`}
          >
            <Trash2 className="size-3.5" />
            <span className="sr-only">Delete topic: {topic.name}</span>
          </ConfirmSubmit>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
          Rename<span className="sr-only"> topic: {topic.name}</span>
        </summary>
        <div className="mt-2 max-w-lg">
          <RenameTopicForm id={topic.id} name={topic.name} />
        </div>
      </details>
    </div>
  );
}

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
  const [space, topics] = await Promise.all([getSpace(user.id, spaceId), listTopics(user.id, spaceId)]);
  if (!space) notFound();
  const allTopics = topics.flatMap((t) => [t, ...t.children]);
  const counts = understandingCounts(allTopics);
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
              confirmMessage={`Delete "${space.title}" with its ${space.goals.length} ${space.goals.length === 1 ? "goal" : "goals"} and ${allTopics.length} ${allTopics.length === 1 ? "topic" : "topics"}? This can't be undone. Archive it instead to keep it.`}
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

      <Card title="Topics" description="Your outline for this space. Set how well you understand each topic; CoursePilot never changes it for you.">
        {allTopics.length > 0 && (
          <p className="mb-3 text-xs text-muted-foreground tabular-nums">
            {allTopics.length} {allTopics.length === 1 ? "topic" : "topics"}
            {UNDERSTANDING_LEVELS.filter(([v]) => counts[v] > 0).map(([v, label]) => ` · ${counts[v]} ${label.toLowerCase()}`).join("")}
          </p>
        )}
        {topics.length === 0 ? (
          <EmptyState message='No topics yet. Add the main things to learn, like "HTML", "CSS" and "JavaScript", then subtopics under them.' />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border px-3">
            {topics.map((t) => (
              <li key={t.id}>
                <TopicItem topic={t} />
                {t.children.length > 0 && (
                  <ul aria-label={`Subtopics of ${t.name}`} className="mb-2 ml-2 border-l-2 border-border pl-4">
                    {t.children.map((c) => (
                      <li key={c.id}>
                        <TopicItem topic={c} isSub />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">What the levels mean</summary>
          <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
            {UNDERSTANDING_LEVELS.map(([v, , description]) => (
              <div key={v} className="contents">
                <dt><UnderstandingBadge level={v} /></dt>
                <dd className="text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
        </details>
        <div className="mt-5 border-t border-border pt-4">
          <h4 className="mb-3 text-sm font-semibold">Add a topic</h4>
          <AddTopicForm spaceId={space.id} parents={topics.map((t) => ({ id: t.id, name: t.name }))} />
        </div>
      </Card>

      <p className="text-sm text-muted-foreground">
        Coming next: links to your courses, and Library resources for this space.
      </p>
    </div>
  );
}
