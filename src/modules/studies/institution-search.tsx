import Link from "next/link";
import { Search } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { inputStyles } from "@/components/ui/form";
import { addFromDirectoryAction } from "./actions";
import type { searchInstitutions } from "./service";

type Results = Awaited<ReturnType<typeof searchInstitutions>>;

/**
 * One search box over the student's own institutions and the shared directory
 * (ADR-030). A plain GET form, so it works without JavaScript. Directory
 * entries are labelled as such and never as verified or official.
 */
export function InstitutionSearch({
  action,
  hidden = {},
  query,
  results,
  returnTo,
  useMineHref,
}: {
  /** Page the search form submits to. */
  action: string;
  /** Extra query parameters to keep, e.g. the setup step. */
  hidden?: Record<string, string>;
  query: string;
  results: Results;
  /** Where to go after adding a directory entry. */
  returnTo?: string;
  /** Set on /setup: picking one of your own institutions just moves on. */
  useMineHref?: string;
}) {
  const searched = query.trim().length > 0;
  const nothing = searched && results.mine.length === 0 && results.directory.length === 0;
  return (
    <div className="space-y-4">
      <form action={action} method="get" role="search" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="flex-1 space-y-1">
          <label htmlFor="institution-q" className="text-sm font-medium">
            Search for your institution
          </label>
          <input id="institution-q" name="q" type="search" defaultValue={query} className={inputStyles} placeholder="For example Addis Ababa University or AAU" />
        </div>
        <button type="submit" className={buttonStyles.secondary}>
          <Search className="size-4" />
          Search
        </button>
      </form>

      {searched && (
        <div className="space-y-4" aria-live="polite">
          {results.mine.length > 0 && (
            <section aria-labelledby="search-mine" className="space-y-2">
              <h3 id="search-mine" className="text-sm font-semibold">Your institutions</h3>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {results.mine.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span>
                      <span className="font-medium">{i.name}</span>
                      {i.shortName && <span className="text-muted-foreground"> ({i.shortName})</span>}
                      <span className="block text-xs text-muted-foreground">Already in your studies</span>
                    </span>
                    {useMineHref && (
                      <Link href={useMineHref} className={buttonStyles.secondary}>
                        Use this<span className="sr-only">: {i.name}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {results.directory.length > 0 && (
            <section aria-labelledby="search-directory" className="space-y-2">
              <h3 id="search-directory" className="text-sm font-semibold">Directory</h3>
              <p className="text-xs text-muted-foreground">
                A short list kept by CoursePilot. Adding one copies its name into your studies, where you can edit it. It doesn&rsquo;t mean CoursePilot works with the university.
              </p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {results.directory.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span>
                      <span className="font-medium">{e.name}</span>
                      {e.shortName && <span className="text-muted-foreground"> ({e.shortName})</span>}
                      <span className="block text-xs text-muted-foreground">{e.country}</span>
                    </span>
                    <form action={addFromDirectoryAction}>
                      <input type="hidden" name="entryId" value={e.id} />
                      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
                      <button type="submit" className={buttonStyles.secondary}>
                        Add<span className="sr-only"> {e.name}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {nothing && <p className="text-sm text-muted-foreground">No institution matches &ldquo;{query}&rdquo;. Add it yourself below.</p>}
        </div>
      )}
    </div>
  );
}
