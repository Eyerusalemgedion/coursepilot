import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink, Plus, Search, Upload } from "lucide-react";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly } from "@/lib/dates";
import { RESOURCE_TYPE_PLURALS, RESOURCE_TYPES } from "@/lib/resources";
import { cn } from "@/lib/utils";
import { LibraryFilterSchema } from "@/modules/library/schema";
import { countResourcesByType, listResources } from "@/modules/library/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage({ searchParams }: PageProps<"/library">) {
  const user = await requireUser();
  const sp = await searchParams;
  const filter = LibraryFilterSchema.parse({ type: typeof sp.type === "string" ? sp.type : undefined, q: typeof sp.q === "string" ? sp.q : undefined });
  const [resources, counts] = await Promise.all([listResources(user.id, filter), countResourcesByType(user.id)]);
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const href = (type?: string) => {
    const p = new URLSearchParams();
    if (type) p.set("type", type);
    if (filter.q) p.set("q", filter.q);
    const s = p.toString();
    return s ? `/library?${s}` : "/library";
  };
  const tab = "rounded-full border px-3 py-1 text-sm transition-colors";

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Links, videos, books, online courses, notes and files you learn from, linked to your spaces, courses and topics. Only you can see them.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/library/new?type=FILE" className={buttonStyles.secondary}>
            <Upload className="size-4" />
            Upload a file
          </Link>
          <Link href="/library/new" className={buttonStyles.primary}>
            <Plus className="size-4" />
            Add to Library
          </Link>
        </div>
      </header>

      {total > 0 && (
        <div className="space-y-3">
          <nav aria-label="Filter by type">
            <ul className="flex flex-wrap gap-2">
              <li>
                <Link href={href()} aria-current={!filter.type ? "page" : undefined} className={cn(tab, !filter.type ? "border-primary bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:bg-surface-muted")}>
                  All <span className="tabular-nums">{total}</span>
                </Link>
              </li>
              {RESOURCE_TYPES.filter((t) => counts[t]).map((t) => (
                <li key={t}>
                  <Link href={href(t)} aria-current={filter.type === t ? "page" : undefined} className={cn(tab, filter.type === t ? "border-primary bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:bg-surface-muted")}>
                    {RESOURCE_TYPE_PLURALS[t]} <span className="tabular-nums">{counts[t]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <form role="search" action="/library" className="flex max-w-md gap-2">
            {filter.type && <input type="hidden" name="type" value={filter.type} />}
            <label htmlFor="library-q" className="sr-only">Search your Library</label>
            <input id="library-q" name="q" type="search" defaultValue={filter.q ?? ""} placeholder="Search titles, authors, sites and file names" className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm placeholder:text-muted-foreground" />
            <button type="submit" className={buttonStyles.secondary}>
              <Search className="size-4" />
              Search
            </button>
          </form>
        </div>
      )}

      <section aria-labelledby="library-heading">
        <h2 id="library-heading" className="sr-only">Your Library</h2>
        {resources.length === 0 ? (
          total === 0 ? (
            <EmptyState illustration="courses" message="Your Library is empty. Save a link, a YouTube video, a book, an online course or a note, or upload a file you want to keep." />
          ) : (
            <EmptyState message="Nothing matches. Try another word or type." actionLabel="Show everything" actionHref="/library" />
          )
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {resources.map((r) => (
              <li key={r.id} className="flex items-start gap-3 p-4">
                <ResourceTile type={r.type} mimeType={r.file?.mimeType} />
                <div className="min-w-0 flex-1">
                  <Link href={`/library/${r.id}`} className="font-medium hover:underline">{r.title}</Link>
                  <p className="text-xs text-muted-foreground">{resourceMeta(r)}</p>
                  {r.description && r.type !== "NOTE" && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>}
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    Updated {formatDateOnly(r.updatedAt)}
                    {r._count.links > 0 && ` · linked to ${r._count.links} ${r._count.links === 1 ? "place" : "places"}`}
                  </p>
                </div>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface-muted">
                    Open<ExternalLink className="size-3.5" />
                    <span className="sr-only"> {r.title} (opens in a new tab)</span>
                  </a>
                )}
                {r.file && (
                  <a href={`/api/files/${r.file.id}`} download={r.file.originalName} className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface-muted">
                    Download<Download className="size-3.5" />
                    <span className="sr-only"> {r.file.originalName}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
