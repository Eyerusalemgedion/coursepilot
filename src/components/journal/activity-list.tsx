import type { ReactNode } from "react";
import Link from "next/link";
import { Clock, Paperclip } from "lucide-react";
import { SpaceTile } from "@/components/learning/space-icon";
import { formatDuration, formatOccurredAt, type ActivityTypeName } from "@/lib/journal";
import { ActivityTypeTile, activityTypeLabel } from "./activity-type";

export type ActivityListItem = {
  id: string;
  type: ActivityTypeName;
  title: string;
  occurredAt: Date;
  hasTime: boolean;
  durationMinutes: number | null;
  course: { id: string; title: string; code: string | null } | null;
  learningSpace: { id: string; title: string; icon: string; color: string } | null;
  topics: { topic: { id: string; name: string } }[];
  _count: { resources: number };
};

/** One journal entry as a card (Journal timeline; search results add `children` below). */
export function ActivityCard({ a, timeZone, headingLevel = 3, children }: { a: ActivityListItem; timeZone: string; headingLevel?: 2 | 3; children?: ReactNode }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <ActivityTypeTile type={a.type} />
        <div className="min-w-0 flex-1 space-y-1">
          <Heading className="text-sm font-semibold">
            <Link href={`/journal/${a.id}`} className="hover:underline">
              {a.title}
            </Link>
          </Heading>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{activityTypeLabel(a.type)}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={a.occurredAt.toISOString()}>{formatOccurredAt(a.occurredAt, a.hasTime, timeZone)}</time>
            {a.durationMinutes && (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                {formatDuration(a.durationMinutes)}
              </span>
            )}
            {a._count.resources > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip className="size-3.5" />
                {a._count.resources} {a._count.resources === 1 ? "Library entry" : "Library entries"}
              </span>
            )}
          </p>
          {(a.course || a.learningSpace) && (
            <p className="flex flex-wrap items-center gap-2 text-xs">
              {a.learningSpace && (
                <span className="inline-flex items-center gap-1.5">
                  <SpaceTile icon={a.learningSpace.icon} color={a.learningSpace.color} size="sm" />
                  {a.learningSpace.title}
                </span>
              )}
              {a.course && <span>{a.course.code ? `${a.course.code} ${a.course.title}` : a.course.title}</span>}
            </p>
          )}
          {a.topics.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Topics">
              {a.topics.map(({ topic }) => (
                <li key={topic.id}>
                  <Link href={`/journal/topics/${topic.id}`} className="inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground hover:underline">
                    {topic.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/** A short list of entries for the dashboard, course and space pages. */
export function CompactActivityList({ items, timeZone }: { items: ActivityListItem[]; timeZone: string }) {
  return (
    <ul className="space-y-2.5">
      {items.map((a) => (
        <li key={a.id} className="flex items-start gap-2.5">
          <ActivityTypeTile type={a.type} size="sm" />
          <div className="min-w-0">
            <Link href={`/journal/${a.id}`} className="block truncate text-sm font-medium hover:underline">
              {a.title}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              {activityTypeLabel(a.type)} · <time dateTime={a.occurredAt.toISOString()}>{formatOccurredAt(a.occurredAt, a.hasTime, timeZone)}</time>
              {a.durationMinutes ? ` · ${formatDuration(a.durationMinutes)}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
