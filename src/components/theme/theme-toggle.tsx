"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ThemeChoice } from "@/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; Icon: LucideIcon }[] = [
  { value: "light", label: "Light theme", Icon: Sun },
  { value: "dark", label: "Dark theme", Icon: Moon },
  { value: "system", label: "Match system theme", Icon: Monitor },
];

// Three icon buttons in a group. aria-pressed tells screen readers which one is
// on; the visible label is the tooltip plus the icon, and the accessible name
// is the aria-label.
export function ThemeToggle({
  value,
  onChange,
  className,
}: {
  value: ThemeChoice;
  onChange: (choice: ThemeChoice) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Theme" className={cn("inline-flex gap-0.5 rounded-lg border border-border bg-surface p-0.5", className)}>
      {OPTIONS.map(({ value: option, label, Icon }) => {
        const on = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-label={label}
            aria-pressed={on}
            title={label}
            onClick={() => onChange(option)}
            className={cn(
              "grid size-7 place-items-center rounded-md transition-colors",
              on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
