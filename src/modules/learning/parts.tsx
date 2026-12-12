import { CircleCheck, CircleDashed, CircleSlash } from "lucide-react";
import { GOAL_STATUS_LABELS } from "@/lib/learning-spaces";

/** "2 of 5 goals done" with a thin bar. The words carry the meaning; the bar is decoration. */
export function GoalProgress({ done, total }: { done: number; total: number }) {
  if (total === 0) return <p className="text-xs text-muted-foreground">No goals yet</p>;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground tabular-nums">
        {done} of {total} {total === 1 ? "goal" : "goals"} done
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-chart-3" aria-hidden="true">
        <div className="h-full rounded-full bg-chart-1" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Goal status as icon + word (never colour alone). */
export function GoalStatusBadge({ status }: { status: keyof typeof GOAL_STATUS_LABELS }) {
  const styles = {
    OPEN: "bg-accent text-accent-foreground",
    DONE: "bg-success-soft text-success",
    DROPPED: "bg-muted text-muted-foreground",
  }[status];
  const Icon = { OPEN: CircleDashed, DONE: CircleCheck, DROPPED: CircleSlash }[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${styles}`}>
      <Icon className="size-3.5" />
      {GOAL_STATUS_LABELS[status]}
    </span>
  );
}
