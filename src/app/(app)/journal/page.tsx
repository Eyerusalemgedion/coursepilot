import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { ActivityCard } from "@/components/journal/activity-list";
import { JournalFilterForm } from "@/components/journal/filter-form";
import { JournalTabs } from "@/components/journal/journal-tabs";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { groupByDay } from "@/lib/journal";
import { filterParams, hasFilters, JournalFilterSchema } from "@/modules/journal/schema";
import { countActivities, listActivities, listFilterOptions } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Journal" };

// The timeline (H2): entries grouped by day, newest first, 20 at a time, with
// filters kept in the URL so a filtered view can be bookmarked or shared with
// yourself.
export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const user = await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const filter = JournalFilterSchema.parse({ type: str("type"), course: str("course"), space: str("space"), topic: str("topic"), from: str("from"), to: str("to") });
  const after = str("after");
  const profile = await getProfile(user.id);
  const [page, total, options] = await Promise.all([listActivities(user.id, { filter, timeZone: profile.timezone, after }), countActivities(user.id), listFilterOptions(user.id)]);
  if (!page) notFound();
  const now = new Date();
  const groups = groupByDay(page.items, profile.timezone, now);
  const filtered = hasFilters(filter);
  const today = toDateOnlyValue(todayDateOnly(now, profile.timezone));
  const pageHref = (cursor?: string) => {
    const q = filterParams(filter, cursor ? { after: cursor } : {});
    return q ? `/journal?${q}` : "/journal";
  };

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

      <JournalTabs current="timeline" />

      {total > 0 && <JournalFilterForm action="/journal" filter={filter} options={options} today={today} open={filtered} />}

      {total === 0 ? (
        <EmptyState message="Nothing recorded yet. After you study, add a short entry: what you did, which topics it covered, and what confused you." actionLabel="Record your first entry" actionHref="/journal/new" />
      ) : groups.length === 0 ? (
        <EmptyState message={after ? "No older entries." : "No entries match these filters."} actionLabel="Clear filters" actionHref="/journal" />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.day} aria-labelledby={`day-${g.day}`} className="space-y-3">
              <h2 id={`day-${g.day}`} className="text-sm font-semibold text-muted-foreground">
                <time dateTime={g.day}>{g.label}</time>
              </h2>
              <ol className="space-y-3">
                {g.items.map((a) => (
                  <li key={a.id}>
                    <ActivityCard a={a} timeZone={profile.timezone} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      {(page.nextCursor || after) && (
        <nav aria-label="Journal pages" className="flex gap-2">
          {after && (
            <Link href={pageHref()} className={buttonStyles.secondary}>
              Newest entries
            </Link>
          )}
          {page.nextCursor && (
            <Link href={pageHref(page.nextCursor)} className={buttonStyles.secondary}>
              Older entries
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
