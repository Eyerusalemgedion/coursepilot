import Link from "next/link";
import { CheckCircle2, Circle, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/card";
import { buttonStyles } from "@/components/ui/button-styles";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { describeDue, formatDateTime } from "@/lib/dates";
import { deleteAssignmentAction, setAssignmentStatusAction } from "./actions";
import { ASSIGNMENT_STATUS_LABELS, type AssignmentStatus } from "./schema";

export type AssignmentListItem = {
  id: string;
  title: string;
  dueAt: Date | null;
  status: AssignmentStatus;
  weight: number | null;
  course?: { id: string; title: string; code: string | null };
};

type AssignmentListProps = {
  assignments: AssignmentListItem[];
  timeZone: string;
  now: Date;
  /** Path to come back to after a status change or delete. Omit for a read-only list. */
  returnTo?: string;
};

export function AssignmentList({ assignments, timeZone, now, returnTo }: AssignmentListProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {assignments.map((a) => {
        const submitted = a.status === "SUBMITTED";
        const overdue = !submitted && a.dueAt !== null && a.dueAt.getTime() < now.getTime();
        return (
          <li key={a.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className={`text-sm font-medium ${submitted ? "text-muted-foreground line-through" : ""}`}>{a.title}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {a.course && (
                  <Link href={`/academic/courses/${a.course.id}`} className="hover:text-foreground hover:underline">
                    {a.course.code ? `${a.course.code} · ` : ""}
                    {a.course.title}
                  </Link>
                )}
                {a.dueAt ? (
                  <span className={overdue ? "font-medium text-danger" : undefined}>
                    {submitted ? "Was due" : describeDue(a.dueAt, now, timeZone)} · <time dateTime={a.dueAt.toISOString()}>{formatDateTime(a.dueAt, timeZone)}</time>
                  </span>
                ) : (
                  <span>No due date</span>
                )}
                {a.weight !== null && <span>{a.weight}% of grade</span>}
                <Badge>{ASSIGNMENT_STATUS_LABELS[a.status]}</Badge>
              </p>
            </div>
            {returnTo && (
              <div className="flex shrink-0 gap-1">
                <form action={setAssignmentStatusAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="status" value={submitted ? "NOT_STARTED" : "SUBMITTED"} />
                  <input type="hidden" name="returnTo" value={returnTo} />
                  {/* The accessible name starts with the visible text (WCAG 2.5.3) and adds which assignment. */}
                  <button type="submit" aria-label={`${submitted ? "Reopen" : "Mark submitted"}: ${a.title}`} className={`${buttonStyles.ghost} px-2`}>
                    {submitted ? <Circle className="size-4" /> : <CheckCircle2 className="size-4" />}
                    {submitted ? "Reopen" : "Mark submitted"}
                  </button>
                </form>
                <Link href={`/academic/assignments/${a.id}/edit`} className={`${buttonStyles.ghost} px-2`}>
                  <Pencil className="size-4" />
                  <span className="sr-only">Edit {a.title}</span>
                </Link>
                <ConfirmSubmit
                  action={deleteAssignmentAction}
                  fields={{ id: a.id, returnTo }}
                  confirmMessage={`Delete "${a.title}"? This cannot be undone.`}
                  className={`${buttonStyles.ghost} px-2 hover:text-danger`}
                >
                  <Trash2 className="size-4" />
                  <span className="sr-only">Delete {a.title}</span>
                </ConfirmSubmit>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
