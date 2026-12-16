"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bell,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Library,
  Lightbulb,
  Menu,
  MessageSquareText,
  NotebookPen,
  Settings,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { SECTIONS } from "@/lib/navigation";
import type { ThemeChoice } from "@/lib/theme";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useThemeChoice } from "@/components/theme/use-theme-choice";
import { setThemeAction } from "@/modules/profile/actions";

// Lucide icons per section. Icons are decorative here (the label is always
// visible), so Lucide's default aria-hidden="true" is what we want.
const SECTION_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  academic: GraduationCap,
  tasks: CalendarCheck,
  reminders: Bell,
  inbox: Inbox,
  learn: BookOpen,
  library: Library,
  journal: NotebookPen,
  settings: Settings,
  fees: Wallet,
  suggestions: Lightbulb,
  assistant: MessageSquareText,
};

// `counts`: how many things wait in a section (pending suggestions), shown next to its name.
function NavLinks({ onNavigate, counts }: { onNavigate?: () => void; counts?: Record<string, number> }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {SECTIONS.map((section) => {
        const Icon = SECTION_ICONS[section.slug];
        const active = pathname === section.href || pathname.startsWith(`${section.href}/`);
        return (
          <li key={section.slug}>
            <Link
              href={section.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2.5">
                {Icon && <Icon className="size-4 shrink-0" />}
                {section.label}
              </span>
              {(counts?.[section.slug] ?? 0) > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                  {counts![section.slug]}
                  <span className="sr-only"> waiting</span>
                </span>
              )}
              {section.status === "planned" && (
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Soon</span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Desktop: fixed sidebar. Mobile: top bar with a menu button.
export function AppNav({ footer, theme, counts }: { footer: React.ReactNode; theme: ThemeChoice; counts?: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  const [themeChoice, setThemeChoice] = useThemeChoice(theme, setThemeAction);
  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface px-3 py-5 md:flex">
        <Brand />
        <nav aria-label="Main" className="mt-6 flex-1">
          <NavLinks counts={counts} />
        </nav>
        <ThemeToggle value={themeChoice} onChange={setThemeChoice} className="mx-3 mb-4 self-start" />
        {footer}
      </aside>

      <div className="sticky top-0 z-20 border-b border-border bg-surface md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Brand />
          <ThemeToggle value={themeChoice} onChange={setThemeChoice} className="ml-auto mr-2" />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm"
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
            <span className="max-[399px]:sr-only">{open ? "Close" : "Menu"}</span>
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Main" className="border-t border-border px-3 py-3">
            <NavLinks onNavigate={() => setOpen(false)} counts={counts} />
            <div className="mt-3 border-t border-border pt-3">{footer}</div>
          </nav>
        )}
      </div>
    </>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 px-3 text-base font-semibold">
      <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">
        C
      </span>
      CoursePilot
    </Link>
  );
}
