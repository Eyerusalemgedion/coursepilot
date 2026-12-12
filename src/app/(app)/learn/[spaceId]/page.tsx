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
import { archiveSpaceAction, deleteGoalAction, deleteSpaceAction, setGoalStatusAction } from "@/modules/learning/actions";
import { AddGoalForm, EditGoalForm } from "@/modules/learning/forms";
import { GoalProgress, GoalStatusBadge } from "@/modules/learning/parts";
import { getSpace } from "@/modules/learning/service";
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
  const space = await getSpace(user.id, (await params).spaceId);
  if (!space) notFound();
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
              confirmMessage={`Delete "${space.title}" and its ${space.goals.length} ${space.goals.length === 1 ? "goal" : "goals"}? This can't be undone. Archive it instead to keep it.`}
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

      <p className="text-sm text-muted-foreground">
        Coming next: topics with how well you understand each one, links to your courses, and Library resources for this space.
      </p>
    </div>
  );
}
