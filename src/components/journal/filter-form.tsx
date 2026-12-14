import Link from "next/link";
import { Filter } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { inputStyles } from "@/components/ui/form";
import { ACTIVITY_TYPES } from "@/lib/journal";
import type { JournalFilter } from "@/modules/journal/schema";
import type { listFilterOptions } from "@/modules/journal/service";

type Options = Awaited<ReturnType<typeof listFilterOptions>>;

/**
 * The timeline filters (H2) as a plain GET form: works without JavaScript, and
 * the URL keeps the filters. Search (H5) reuses it with its words kept in `q`.
 */
export function JournalFilterForm({ action, filter, options, today, open, q }: { action: "/journal" | "/journal/search"; filter: JournalFilter; options: Options; today: string; open: boolean; q?: string }) {
  const clearHref = q ? `${action}?q=${encodeURIComponent(q)}` : action;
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
      <form action={action} role="search" aria-label="Filter journal entries" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {q && <input type="hidden" name="q" value={q} />}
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
            <Link href={clearHref} className={buttonStyles.secondary}>Clear filters</Link>
          )}
        </div>
      </form>
    </details>
  );
}
