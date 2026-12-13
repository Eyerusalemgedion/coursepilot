import { BookOpen, BookText, CircleHelp, ClipboardCheck, Dumbbell, Hammer, MonitorPlay, RotateCcw, Users, type LucideIcon } from "lucide-react";
import { ACTIVITY_TYPE_LABELS, type ActivityTypeName } from "@/lib/journal";
import { cn } from "@/lib/utils";

const ICONS: Record<ActivityTypeName, LucideIcon> = {
  STUDIED: BookOpen,
  WATCHED: MonitorPlay,
  READ: BookText,
  ATTENDED: Users,
  PRACTICED: Dumbbell,
  CREATED: Hammer,
  REVIEWED: RotateCcw,
  QUESTIONED: CircleHelp,
  ASSESSED: ClipboardCheck,
};

/** The kind of entry as a small tile. Decorative: the label is always written next to it. */
export function ActivityTypeTile({ type, size = "md" }: { type: ActivityTypeName; size?: "sm" | "md" }) {
  const Icon = ICONS[type];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground", size === "sm" ? "size-6" : "size-9")} aria-hidden="true">
      <Icon className={size === "sm" ? "size-3.5" : "size-4.5"} />
    </span>
  );
}

export function activityTypeLabel(type: ActivityTypeName) {
  return ACTIVITY_TYPE_LABELS[type];
}
