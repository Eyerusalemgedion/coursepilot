import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Filter, Plus } from "lucide-react";
import { ActivityCard } from "@/components/journal/activity-list";
import { JournalTabs } from "@/components/journal/journal-tabs";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { inputStyles } from "@/components/ui/form";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { ACTIVITY_TYPES, groupByDay } from "@/lib/journal";
import { filterParams, hasFilters, JournalFilterSchema, type JournalFilter } from "@/modules/journal/schema";
import { countActivities, listActivities, listFilterOptions } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Journal" };

// The timeline (H2): entries grouped by day, newest first, 20 at a time, with
// filters kept in the URL so a filtered view can be bookmarked or shared with
// yourself. Topic history, questions and search come in H3–H6.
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

      {total > 0 && <FilterForm filter={filter} options={options} today={today} open={filtered} />}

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

type Options = Awaited<ReturnType<typeof listFilterOptions>>;

/** A plain GET form: works without JavaScript, and the URL keeps the filters. */
function FilterForm({ filter, options, today, open }: { filter: JournalFilter; options: Options; today: string; open: boolean }) {
  const courseName = (c: { title: string; code: string | null }) => (c.code ? `${c.code} ${c.title}` : c.title);
  const names = new Map(options.topics.map((t) => [t.id, t.name]));
  const topicGroups = [
    ...options.spaces.map((s) => ({ label: `Topics in ${s.title}`, topics: options.topics.filter((t) => t.learningSpaceId === s.id) })),
    ...options.courses.map((c) => ({ label: `Topics in ${courseName(c)}`, topics: options.topics.filter((t) => t.courseId === c.id) })),
  ].filter((g) => g.topics.length > 0);
  const label = "block text-xs font-medium text-muted-foreground";
  return (
    <details open={open} className="group rounded-xl border border-border bg-surface p-4 shadow-sm">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Filter className="size-4" />
        Filter entries
        {open && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">On</span>}
      </summary>
      <form action="/journal" role="search" aria-label="Filter journal entries" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <label htmlFor="filter-type" className={label}>What you did</label>
          <select id="filter-type" name="type" defaultValue={filter.type ?? ""} className={inputStyles}>
            <option value="">Anything</option>
            {ACTIVITY_TYPES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-course" className={label}>Course</label>
          <select id="filter-course" name="course" defaultValue={filter.course ?? ""} className={inputStyles}>
            <option value="">Any course</option>
            {options.courses.map((c) => (
              <option key={c.id} value={c.id}>{courseName(c)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-space" className={label}>Learning Space</label>
          <select id="filter-space" name="space" defaultValue={filter.space ?? ""} className={inputStyles}>
            <option value="">Any space</option>
            {options.spaces.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-topic" className={label}>Topic</label>
          <select id="filter-topic" name="topic" defaultValue={filter.topic ?? ""} className={inputStyles}>
            <option value="">Any topic</option>
            {topicGroups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.parentId ? `${names.get(t.parentId)} › ${t.name}` : t.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-from" className={label}>From</label>
          <input id="filter-from" name="from" type="date" max={today} defaultValue={filter.from ?? ""} className={inputStyles} />
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-to" className={label}>To</label>
          <input id="filter-to" name="to" type="date" max={today} defaultValue={filter.to ?? ""} className={inputStyles} />
        </div>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <button type="submit" className={buttonStyles.primary}>Apply filters</button>
          {open && (
            <Link href="/journal" className={buttonStyles.secondary}>Clear filters</Link>
          )}
        </div>
      </form>
    </details>
  );
}
