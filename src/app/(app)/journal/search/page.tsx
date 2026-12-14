import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { ActivityCard } from "@/components/journal/activity-list";
import { JournalFilterForm } from "@/components/journal/filter-form";
import { JournalTabs } from "@/components/journal/journal-tabs";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { inputStyles } from "@/components/ui/form";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { MAX_SEARCH_LENGTH, type Snippet } from "@/lib/search";
import { hasFilters, JournalFilterSchema } from "@/modules/journal/schema";
import { ENTRY_FIELD_LABELS, RESOURCE_FIELD_LABELS, SEARCH_RESULTS_PER_GROUP, searchLearning } from "@/modules/journal/search";
import { listFilterOptions } from "@/modules/journal/service";
import { UnderstandingBadge } from "@/modules/learning/parts";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export async function generateMetadata({ searchParams }: PageProps<"/journal/search">): Promise<Metadata> {
  const q = (await searchParams).q;
  return { title: typeof q === "string" && q.trim() ? `Search: ${q.trim().slice(0, 60)}` : "Search your learning" };
}

// Search (H5, ADR-041): one box over journal entries, Library entries (notes
// and text read from files included) and topics. Every word must appear, each
// as the start of a word, in any language. The timeline filters narrow the
// journal entries. A plain GET form, so a search can be bookmarked.
export default async function JournalSearchPage({ searchParams }: PageProps<"/journal/search">) {
  const user = await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const q = (str("q") ?? "").slice(0, MAX_SEARCH_LENGTH).trim();
  const filter = JournalFilterSchema.parse({ type: str("type"), course: str("course"), space: str("space"), topic: str("topic"), from: str("from"), to: str("to") });
  const profile = await getProfile(user.id);
  const [result, options] = await Promise.all([searchLearning(user.id, { query: q, filter, timeZone: profile.timezone }), listFilterOptions(user.id)]);
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));
  const filtered = hasFilters(filter);
  const searched = result.terms.length > 0;
  const total = result.entryCount + result.resources.length + result.topics.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Journal</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Search everything you recorded: journal entries, notes and other Library entries (including text read from your files), and topics. Any language works.
          </p>
        </div>
        <Link href="/journal/new" className={buttonStyles.primary}>
          <Plus className="size-4" />
          Record learning
        </Link>
      </header>

      <JournalTabs current="search" />

      <form action="/journal/search" role="search" aria-label="Search your learning" className="space-y-2">
        <label htmlFor="search-q" className="block text-sm font-medium">
          Search for
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="search-q" name="q" type="search" defaultValue={q} maxLength={MAX_SEARCH_LENGTH} className={inputStyles} aria-describedby="search-q-hint" />
          {/* Keep the filters when searching again. */}
          {(["type", "course", "space", "topic", "from", "to"] as const).map((k) => (filter[k] ? <input key={k} type="hidden" name={k} value={filter[k]} /> : null))}
          <button type="submit" className={buttonStyles.primary}>
            <Search className="size-4" />
            Search
          </button>
        </div>
        <p id="search-q-hint" className="text-xs text-muted-foreground">
          Every word must appear. The start of a word is enough: &quot;recur&quot; finds &quot;recursion&quot;, &quot;ተደጋ&quot; finds &quot;ተደጋጋሚነት&quot;.
        </p>
      </form>

      <JournalFilterForm action="/journal/search" filter={filter} options={options} today={today} open={filtered} q={q} />

      {!searched ? (
        <EmptyState message={q ? "Type a word with at least one letter or digit." : "Type a word above to search your journal, Library and topics."} />
      ) : total === 0 ? (
        <EmptyState message={filtered ? `Nothing matches "${q}" with these filters.` : `Nothing matches "${q}".`} actionLabel={filtered ? "Search without filters" : undefined} actionHref={filtered ? `/journal/search?q=${encodeURIComponent(q)}` : undefined} />
      ) : (
        <div className="space-y-8">
          <p role="status" className="text-sm text-muted-foreground">
            {resultCount(total)} for &quot;{q}&quot;
            {filtered && ". Filters narrow journal entries only, so Library entries and topics are hidden while they're on"}.
          </p>

          {result.entries.length > 0 && (
            <section aria-labelledby="results-entries" className="space-y-3">
              <h2 id="results-entries" className="text-sm font-semibold text-muted-foreground">
                Journal entries ({result.entryCount > SEARCH_RESULTS_PER_GROUP ? `first ${SEARCH_RESULTS_PER_GROUP} of ${result.entryCount}` : result.entryCount})
              </h2>
              <ol className="space-y-3">
                {result.entries.map(({ activity, matches }) => (
                  <li key={activity.id}>
                    <ActivityCard a={activity} timeZone={profile.timezone}>
                      <Matches matches={matches.filter((m) => m.field !== "title").map((m) => ({ label: ENTRY_FIELD_LABELS[m.field], snippet: m.snippet }))} />
                    </ActivityCard>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {result.resources.length > 0 && (
            <section aria-labelledby="results-library" className="space-y-3">
              <h2 id="results-library" className="text-sm font-semibold text-muted-foreground">
                Library ({result.resources.length})
              </h2>
              <ol className="space-y-3">
                {result.resources.map(({ resource: r, matches }) => (
                  <li key={r.id} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                    <div className="flex items-start gap-3">
                      <ResourceTile type={r.type} mimeType={r.file?.mimeType} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-sm font-semibold">
                          <Link href={`/library/${r.id}`} className="hover:underline">
                            {r.title}
                          </Link>
                        </h3>
                        <p className="text-xs text-muted-foreground">{resourceMeta(r)}</p>
                        <Matches matches={matches.filter((m) => m.field !== "title").map((m) => ({ label: RESOURCE_FIELD_LABELS[m.field], snippet: m.snippet }))} />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {result.topics.length > 0 && (
            <section aria-labelledby="results-topics" className="space-y-3">
              <h2 id="results-topics" className="text-sm font-semibold text-muted-foreground">
                Topics ({result.topics.length})
              </h2>
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
                {result.topics.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <Link href={`/journal/topics/${t.id}`} className="text-sm font-medium hover:underline">
                        {t.parent ? `${t.parent.name} › ${t.name}` : t.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{t.learningSpace ? t.learningSpace.title : t.course ? (t.course.code ? `${t.course.code} ${t.course.title}` : t.course.title) : null}</p>
                    </div>
                    <UnderstandingBadge level={t.understanding} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function resultCount(n: number) {
  return `${n} ${n === 1 ? "result" : "results"}`;
}

/** Where the words were found, with the matching word marked. */
function Matches({ matches }: { matches: { label: string; snippet: Snippet }[] }) {
  if (!matches.length) return null;
  return (
    <dl className="space-y-1 pt-1">
      {matches.map((m) => (
        <div key={m.label} className="text-xs">
          <dt className="inline font-medium text-muted-foreground">{m.label}: </dt>
          <dd className="inline break-words">
            {m.snippet.before}
            <mark className="rounded-sm bg-warning-soft px-0.5 text-foreground">{m.snippet.match}</mark>
            {m.snippet.after}
          </dd>
        </div>
      ))}
    </dl>
  );
}
