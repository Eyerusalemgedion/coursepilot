import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { describeWhen, formatDateTime } from "@/lib/dates";
import { deleteAssessmentAction } from "./actions";
import { ASSESSMENT_KIND_LABELS, type AssessmentKind } from "./schema";

export type AssessmentListItem = {
  id: string;
  title: string;
  kind: AssessmentKind;
  scheduledAt: Date | null;
  location: string | null;
  weight: number | null;
  result?: { score: number | null; maxScore: number | null; grade: string | null } | null;
  course?: { id: string; title: string; code: string | null };
};

export function formatResult(r: { score: number | null; maxScore: number | null; grade: string | null }) {
  const parts: string[] = [];
  if (r.score !== null && r.maxScore !== null) {
    parts.push(`${r.score} / ${r.maxScore} (${Math.round((r.score / r.maxScore) * 1000) / 10}%)`);
  }
  if (r.grade) parts.push(r.grade);
  return parts.join(" · ");
}

type AssessmentListProps = {
  assessments: AssessmentListItem[];
  timeZone: string;
  now: Date;
  /** Show edit/delete buttons. Omit for a read-only list (dashboard). */
  editable?: boolean;
};

export function AssessmentList({ assessments, timeZone, now, editable }: AssessmentListProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {assessments.map((a) => (
        <li key={a.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>{a.title}</span>
              <Badge>{ASSESSMENT_KIND_LABELS[a.kind]}</Badge>
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {a.course && (
                <Link href={`/academic/courses/${a.course.id}`} className="hover:text-foreground hover:underline">
                  {a.course.code ? `${a.course.code} · ` : ""}
                  {a.course.title}
                </Link>
              )}
              {a.scheduledAt ? (
                <span>
                  {describeWhen(a.scheduledAt, now, timeZone)} · <time dateTime={a.scheduledAt.toISOString()}>{formatDateTime(a.scheduledAt, timeZone)}</time>
                </span>
              ) : (
                <span>No date yet</span>
              )}
              {a.location && <span>{a.location}</span>}
              {a.weight !== null && <span>{a.weight}% of grade</span>}
              {a.result && <span className="font-medium text-foreground">Result: {formatResult(a.result)}</span>}
            </p>
          </div>
          {editable && (
            <div className="flex shrink-0 gap-1">
              <Link href={`/academic/assessments/${a.id}/edit`} className={`${buttonStyles.ghost} px-2`} aria-label={`${a.result ? "Edit" : "Add result"}: ${a.title}`}>
                <Pencil className="size-4" />
                <span className="hidden sm:inline">{a.result ? "Edit" : "Add result"}</span>
              </Link>
              <ConfirmSubmit
                action={deleteAssessmentAction}
                fields={{ id: a.id }}
                confirmMessage={`Delete "${a.title}" and its result? This cannot be undone.`}
                className={`${buttonStyles.ghost} px-2 hover:text-danger`}
              >
                <Trash2 className="size-4" />
                <span className="sr-only">Delete {a.title}</span>
              </ConfirmSubmit>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
