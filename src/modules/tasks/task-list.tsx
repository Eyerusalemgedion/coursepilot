import Link from "next/link";
import { CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { describeDue, describeWhen, formatDateTime } from "@/lib/dates";
import { deleteTaskAction, setTaskDoneAction } from "./actions";
import { TASK_KIND_LABELS, type TaskKind } from "./schema";

export type TaskListItem = {
  id: string;
  title: string;
  kind: TaskKind;
  dueAt: Date | null;
  durationMinutes: number | null;
  completedAt: Date | null;
  course: { id: string; title: string; code: string | null } | null;
};

type TaskListProps = {
  tasks: TaskListItem[];
  timeZone: string;
  now: Date;
  /** Where to come back to after done/delete. Omit for a read-only list. */
  returnTo?: string;
};

export function TaskList({ tasks, timeZone, now, returnTo }: TaskListProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {tasks.map((t) => {
        const done = t.completedAt !== null;
        const overdue = !done && t.kind === "TASK" && t.dueAt !== null && t.dueAt.getTime() < now.getTime();
        const toggleLabel = done ? "Mark not done" : "Mark done";
        return (
          <li key={t.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              {returnTo && (
                <form action={setTaskDoneAction}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="done" value={done ? "false" : "true"} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <button type="submit" aria-label={`${toggleLabel}: ${t.title}`} title={toggleLabel} className="mt-0.5 rounded-full text-muted-foreground hover:text-primary">
                    {done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
                  </button>
                </form>
              )}
              <div className="min-w-0">
                <p className={`flex flex-wrap items-center gap-2 text-sm font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
                  <span>{t.title}</span>
                  {t.kind !== "TASK" && <Badge>{TASK_KIND_LABELS[t.kind]}</Badge>}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  {t.dueAt ? (
                    <span className={overdue ? "font-medium text-danger" : undefined}>
                      {t.kind === "TASK" && !done ? describeDue(t.dueAt, now, timeZone) : describeWhen(t.dueAt, now, timeZone)} ·{" "}
                      <time dateTime={t.dueAt.toISOString()}>{formatDateTime(t.dueAt, timeZone)}</time>
                      {t.durationMinutes ? ` · ${t.durationMinutes} min` : ""}
                    </span>
                  ) : (
                    <span>No date</span>
                  )}
                  {t.course && (
                    <Link href={`/academic/courses/${t.course.id}`} className="hover:text-foreground hover:underline">
                      {t.course.code ?? t.course.title}
                    </Link>
                  )}
                </p>
              </div>
            </div>
            {returnTo && (
              <div className="flex shrink-0 gap-1 self-end sm:self-auto">
                <Link href={`/tasks/${t.id}/edit`} className={`${buttonStyles.ghost} px-2`}>
                  <Pencil className="size-4" />
                  <span className="sr-only">Edit {t.title}</span>
                </Link>
                <ConfirmSubmit
                  action={deleteTaskAction}
                  fields={{ id: t.id, returnTo }}
                  confirmMessage={`Delete "${t.title}"? This cannot be undone.`}
                  className={`${buttonStyles.ghost} px-2 hover:text-danger`}
                >
                  <Trash2 className="size-4" />
                  <span className="sr-only">Delete {t.title}</span>
                </ConfirmSubmit>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
