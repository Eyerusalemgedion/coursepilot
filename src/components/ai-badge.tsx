import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

// The label on everything AI wrote (ADR-043). Short visually, full words for
// screen readers, and never colour alone: it always says "AI".
export function AIBadge({ className, srLabel = "Written by AI" }: { className?: string; srLabel?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-foreground", className)}>
      <Sparkles className="size-3" />
      <span aria-hidden="true">AI</span>
      <span className="sr-only">{srLabel}</span>
    </span>
  );
}
