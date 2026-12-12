import Link from "next/link";
import { CheckSquare, ClipboardList, Flag, GraduationCap, Wallet, type LucideIcon } from "lucide-react";
import type { CalendarItem as Item, CalendarItemType } from "./service";

// Each type has an icon and a spoken label, so the meaning never depends on colour alone.
export const TYPE_META: Record<CalendarItemType, { icon: LucideIcon; label: string }> = {
  assignment: { icon: ClipboardList, label: "Assignment" },
  assessment: { icon: GraduationCap, label: "Exam or quiz" },
  task: { icon: CheckSquare, label: "Task" },
  term: { icon: Flag, label: "Term" },
  fee: { icon: Wallet, label: "Fee" },
};

export function CalendarItemLink({ item, time, compact }: { item: Item; time: string | null; compact?: boolean }) {
  const { icon: Icon, label } = TYPE_META[item.type];
  return (
    <Link
      href={item.href}
      className={`flex items-start gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-accent ${item.done ? "text-muted-foreground line-through" : ""}`}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span className={compact ? "line-clamp-2" : undefined}>
        <span className="sr-only">{label}{item.done ? " (done)" : ""}: </span>
        {time && <span className="tabular-nums text-muted-foreground">{time} </span>}
        {item.title}
        {item.course && !compact && <span className="text-muted-foreground"> · {item.course}</span>}
      </span>
    </Link>
  );
}
