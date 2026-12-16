import Link from "next/link";
import { BookOpenCheck, CalendarClock, CircleHelp, Dumbbell, Target, type LucideIcon } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import type { NextStep, StepKind } from "@/lib/next-steps";

const ICONS: Record<StepKind, LucideIcon> = { deadline: CalendarClock, practice: Dumbbell, question: CircleHelp, continue: BookOpenCheck, goal: Target };

// Dashboard "Next steps" (A6, ADR-047). Picked by fixed rules from the
// student's own records, each with its reason; no AI involved.
export function NextStepsCard({ steps }: { steps: NextStep[] }) {
  return (
    <section aria-labelledby="next-steps-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <h2 id="next-steps-heading" className="text-base font-semibold">Next steps</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Picked from your own deadlines, topics, questions and journal, with the reason for each. No AI is used here.
      </p>
      {steps.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border bg-surface-muted/50 px-4 py-5 text-center text-sm text-muted-foreground">
          Nothing needs you right now. Deadlines in the next week, topics you mark “Needs review”, questions you write down and next steps from your journal will show up here.
        </p>
      ) : (
        <ol className="mt-4 space-y-3">
          {steps.map((s, i) => {
            const Icon = ICONS[s.kind];
            return (
              <li key={`${s.kind}-${i}`} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-primary">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{s.title}</p>
                    <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.reason}</p>
                  </div>
                </div>
                <Link href={s.href} aria-label={`${s.action}: ${s.title}`} className={`${buttonStyles.secondary} shrink-0 self-start sm:self-center`}>
                  {s.action}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
