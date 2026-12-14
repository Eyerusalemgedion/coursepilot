import Link from "next/link";
import { cn } from "@/lib/utils";

// The Journal's views (owner's decision 2: one "Journal" section holds the
// timeline, topics, questions and search).
const TABS = [
  { key: "timeline", label: "Timeline", href: "/journal" },
  { key: "topics", label: "Topics", href: "/journal/topics" },
  { key: "questions", label: "Questions", href: "/journal/questions" },
  { key: "search", label: "Search", href: "/journal/search" },
] as const;

export function JournalTabs({ current }: { current: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Journal views" className="border-b border-border">
      <ul className="-mb-px flex gap-4">
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={current === t.key ? "page" : undefined}
              className={cn(
                "inline-block border-b-2 px-1 pb-2 text-sm font-medium",
                current === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
