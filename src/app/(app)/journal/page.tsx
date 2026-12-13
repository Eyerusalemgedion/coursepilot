import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Paperclip, Plus } from "lucide-react";
import { ActivityTypeTile, activityTypeLabel } from "@/components/journal/activity-type";
import { SpaceTile } from "@/components/learning/space-icon";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDuration, formatOccurredAt } from "@/lib/journal";
import { isOwnActivity, listActivities } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Journal" };

// H1: every entry, newest first, 20 at a time. Day groups, filters, topic
// history, questions and search come in H2–H6 (docs/LEARNING_HISTORY.md).
export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const user = await requireUser();
  const sp = await searchParams;
  const after = typeof sp.after === "string" ? sp.after : undefined;
  if (after && !(await isOwnActivity(user.id, after))) notFound();
  const [{ items, nextCursor }, profile] = await Promise.all([listActivities(user.id, after), getProfile(user.id)]);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Journal</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            What you studied, watched, read and practiced, and what you made of it. Your record of learning, private to you.
          </p>
        </div>
        <Link href="/journal/new" className={buttonStyles.primary}>
          <Plus className="size-4" />
          Record learning
        </Link>
      </header>

      {items.length === 0 ? (
        after ? (
          <p className="text-sm text-muted-foreground">No older entries.</p>
        ) : (
          <EmptyState message="Nothing recorded yet. After you study, add a short entry: what you did, which topics it covered, and what confused you." actionLabel="Record your first entry" actionHref="/journal/new" />
        )
      ) : (
        <ol className="space-y-3" aria-label={after ? "Older journal entries" : "Journal entries, newest first"}>
          {items.map((a) => (
            <li key={a.id} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <ActivityTypeTile type={a.type} />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="text-sm font-semibold">
                    <Link href={`/journal/${a.id}`} className="hover:underline">
                      {a.title}
                    </Link>
                  </h2>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{activityTypeLabel(a.type)}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={a.occurredAt.toISOString()}>{formatOccurredAt(a.occurredAt, a.hasTime, profile.timezone)}</time>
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
                        <li key={topic.id} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                          {topic.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {(nextCursor || after) && (
        <nav aria-label="Journal pages" className="flex gap-2">
          {after && (
            <Link href="/journal" className={buttonStyles.secondary}>
              Newest entries
            </Link>
          )}
          {nextCursor && (
            <Link href={`/journal?after=${nextCursor}`} className={buttonStyles.secondary}>
              Older entries
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
