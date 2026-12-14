import { CircleCheck, CircleHelp } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { formatOccurredAt } from "@/lib/journal";
import { reopenQuestionAction } from "./actions";
import { ResolveQuestionForm } from "./question-forms";

type Question = { id: string; title: string; confusedBy: string | null; questionResolvedAt: Date | null; questionAnswer: string | null };

/**
 * An entry's open question (H6): what confused the student, whether it is
 * resolved, the answer they wrote, and the button to resolve or reopen it.
 */
export function QuestionBlock({ q, timeZone, showQuestion = true }: { q: Question; timeZone: string; showQuestion?: boolean }) {
  if (!q.confusedBy) return null;
  const resolved = q.questionResolvedAt;
  return (
    <div className="space-y-2">
      {showQuestion && <p className="text-sm whitespace-pre-line">{q.confusedBy}</p>}
      {resolved ? (
        <>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium">
            <CircleCheck className="size-3.5 text-success" />
            Resolved <time dateTime={resolved.toISOString()}>{formatOccurredAt(resolved, false, timeZone)}</time>
          </p>
          {q.questionAnswer && (
            <div className="rounded-lg bg-surface-muted p-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground">What you found out</p>
              <p className="mt-0.5 whitespace-pre-line">{q.questionAnswer}</p>
            </div>
          )}
          <form action={reopenQuestionAction}>
            <input type="hidden" name="id" value={q.id} />
            <button type="submit" className={buttonStyles.ghost}>
              Reopen<span className="sr-only"> the question in {q.title}</span>
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium">
            <CircleHelp className="size-3.5 text-warning" />
            Open question
          </p>
          <ResolveQuestionForm id={q.id} title={q.title} />
        </>
      )}
    </div>
  );
}
