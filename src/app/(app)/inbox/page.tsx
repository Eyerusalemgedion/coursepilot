import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { inputStyles } from "@/components/ui/form";
import { formatDateOnly } from "@/lib/dates";
import { listCourses } from "@/modules/courses/service";
import { markChangesNoticedAction, setSavedAction } from "@/modules/inbox/actions";
import { moveText, ReasonList, RELEVANCE_LABELS, sourceText } from "@/modules/inbox/parts";
import { AddPanel } from "@/modules/inbox/add-panel";
import { PasteForm } from "@/modules/inbox/paste-form";
import { CATEGORIES, CATEGORY_LABELS, ListFilterSchema, VIEW_LABELS, VIEWS, type InboxView, type ListFilter } from "@/modules/inbox/schema";
import { syncStaleClassroom } from "@/modules/classroom/service";
import { syncStaleFeeds } from "@/modules/feeds/service";
import { inboxCounts, listAnnouncements, listUnnoticedChanges, type AnnouncementListItem } from "@/modules/inbox/service";
import { telegramConfig } from "@/server/env";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Inbox" };

const EMPTY_MESSAGES: Record<InboxView, string> = {
  "for-me": "Nothing here yet. Announcements that mention your courses, program or year will show up here.",
  review: "Nothing needs review. When CoursePilot can't tell whether something is for you, it waits here instead of being hidden.",
  all: "Your inbox is empty. Paste an announcement above to add the first one.",
  saved: "No saved announcements. Use Save on anything you want to keep handy.",
};

function hrefFor(filter: ListFilter, change: Partial<Record<keyof ListFilter, string | undefined>>) {
  const next: Record<string, string | undefined> = {
    view: filter.view,
    category: filter.category,
    course: filter.course,
    q: filter.q,
    unread: filter.unread ? "1" : undefined,
    ...change,
  };
  const params = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])));
  const qs = params.toString();
  return qs ? `/inbox?${qs}` : "/inbox";
}

function Item({ a, returnTo }: { a: AnnouncementListItem; returnTo: string }) {
  const unread = a.readAt === null;
  const message = a.messages[0];
  return (
    <li className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <p className="flex flex-wrap items-center gap-2">
            {unread && (
              <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            )}
            <Link href={`/inbox/${a.id}`} className={`hover:underline ${unread ? "font-semibold" : "font-medium"}`}>
              {unread && <span className="sr-only">Unread: </span>}
              {a.title}
            </Link>
            <Badge>{CATEGORY_LABELS[a.category]}</Badge>
            {a.relevance !== "RELEVANT" && <Badge>{RELEVANCE_LABELS[a.relevance]}</Badge>}
            {a._count.suggestions > 0 && <Badge>{a._count.suggestions === 1 ? "1 suggestion" : `${a._count.suggestions} suggestions`}</Badge>}
          </p>
          <p className="text-xs text-muted-foreground">
            {[sourceText(message), formatDateOnly(a.publishedAt), ...a.courses.map((c) => c.course.code ?? c.course.title)].join(" · ")}
          </p>
          {a.relevanceSetBy === "USER" ? (
            <p className="text-sm text-muted-foreground">You marked this as {RELEVANCE_LABELS[a.relevance].toLowerCase()}.</p>
          ) : (
            <ReasonList reasons={a.relevanceReasons.slice(0, 2)} />
          )}
        </div>
        <form action={setSavedAction} className="shrink-0">
          <input type="hidden" name="id" value={a.id} />
          <input type="hidden" name="on" value={a.savedAt ? "false" : "true"} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <button type="submit" className={`${buttonStyles.ghost} px-2`} aria-label={`${a.savedAt ? "Unsave" : "Save"}: ${a.title}`} aria-pressed={Boolean(a.savedAt)}>
            {a.savedAt ? <BookmarkCheck className="size-4 text-primary" /> : <Bookmark className="size-4" />}
          </button>
        </form>
      </div>
    </li>
  );
}

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const user = await requireUser();
  const raw = await searchParams;
  const pick = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const filter = ListFilterSchema.parse({ view: pick("view"), category: pick("category"), course: pick("course"), q: pick("q"), unread: pick("unread") });

  // Moodle calendar links (over 6 hours old) and Google Classroom (over 3 hours) are re-read after this page is
  // sent, so opening the Inbox never waits on Moodle. New items show on the next visit.
  after(async () => {
    await syncStaleFeeds(user.id);
    await syncStaleClassroom(user.id);
  });

  const [items, counts, courses, resorted] = await Promise.all([
    listAnnouncements(user.id, filter),
    inboxCounts(user.id),
    listCourses(user.id),
    listUnnoticedChanges(user.id),
  ]);
  const telegramReady = telegramConfig() !== null;
  const returnTo = hrefFor(filter, {});
  const filtered = Boolean(filter.category || filter.course || filter.q || filter.unread);
  const tabCount: Partial<Record<InboxView, number>> = { "for-me": counts.forMeUnread, review: counts.review };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Inbox</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Announcements in one place, sorted by whether they concern you. Paste one from anywhere; CoursePilot keeps the original and shows why it put it where it did.
        </p>
      </header>

      {resorted.total > 0 && (
        <section aria-labelledby="resorted-heading" className="rounded-xl border border-border bg-surface p-5">
          <h2 id="resorted-heading" className="text-sm font-semibold">
            {resorted.total === 1 ? "1 announcement was sorted again" : `${resorted.total} announcements were sorted again`}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You changed your courses or studies, so CoursePilot checked your Inbox again. Nothing was deleted, and read and saved marks stay as they were.
          </p>
          <ul className="mt-3 space-y-3 text-sm">
            {resorted.items.map((c) => (
              <li key={c.id}>
                <Link href={`/inbox/${c.announcement.id}`} className="font-medium hover:underline">{c.announcement.title}</Link>
                <span className="text-muted-foreground">: {moveText(c.fromRelevance, c.toRelevance)}</span>
                <div className="mt-1">
                  <ReasonList reasons={c.reasons.filter((r) => r.kind !== "match" || c.toRelevance === "RELEVANT").slice(0, 2)} />
                </div>
              </li>
            ))}
          </ul>
          {resorted.total > resorted.items.length && (
            <p className="mt-3 text-xs text-muted-foreground">
              And {resorted.total - resorted.items.length} more. Each one shows its sorting history when you open it.
            </p>
          )}
          <form action={markChangesNoticedAction} className="mt-4">
            <input type="hidden" name="returnTo" value={returnTo} />
            <button type="submit" className={buttonStyles.secondary}>Got it</button>
          </form>
        </section>
      )}

      <AddPanel initiallyOpen={counts.total === 0}>
        <div className="mt-4">
          <PasteForm />
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {telegramReady ? "You can also forward announcements to the CoursePilot Telegram bot. " : ""}
          Moodle deadlines and Google Classroom posts can come in automatically:{" "}
          <Link href="/settings#sources-heading" className="font-medium text-primary hover:underline">connect them in Settings</Link>.
        </p>
      </AddPanel>

      <nav aria-label="Inbox views">
        <ul className="flex flex-wrap gap-1 border-b border-border">
          {VIEWS.map((v) => {
            const current = v === filter.view;
            return (
              <li key={v}>
                <Link
                  href={hrefFor(filter, { view: v })}
                  aria-current={current ? "page" : undefined}
                  className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm ${current ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                >
                  {VIEW_LABELS[v]}
                  {tabCount[v] ? (
                    <span className="rounded-full bg-surface-muted px-1.5 text-xs">
                      {tabCount[v]}
                      <span className="sr-only"> unread</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <form method="get" action="/inbox" className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto_auto] sm:items-end" role="search" aria-label="Filter announcements">
        <input type="hidden" name="view" value={filter.view} />
        <div className="space-y-1.5">
          <label htmlFor="inbox-q" className="block text-sm font-medium">Search</label>
          <input id="inbox-q" name="q" type="search" defaultValue={filter.q ?? ""} maxLength={100} className={inputStyles} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="inbox-category" className="block text-sm font-medium">Category</label>
          <select id="inbox-category" name="category" defaultValue={filter.category ?? ""} className={inputStyles}>
            <option value="">Any</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="inbox-course" className="block text-sm font-medium">Course</label>
          <select id="inbox-course" name="course" defaultValue={filter.course ?? ""} className={inputStyles}>
            <option value="">Any</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.code ? `${c.code} · ${c.title}` : c.title}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="unread" value="1" defaultChecked={filter.unread} className="size-4 accent-primary" />
          Unread only
        </label>
        <div className="flex gap-2">
          <button type="submit" className={buttonStyles.secondary}>Filter</button>
          {filtered && (
            <Link href={hrefFor(filter, { category: undefined, course: undefined, q: undefined, unread: undefined })} className={buttonStyles.ghost}>
              Clear
            </Link>
          )}
        </div>
      </form>

      <section aria-labelledby="list-heading" className="space-y-3">
        <h2 id="list-heading" className="text-sm font-medium text-muted-foreground">
          {VIEW_LABELS[filter.view]}: {items.length} {items.length === 1 ? "announcement" : "announcements"}
        </h2>
        {items.length === 0 ? (
          <EmptyState illustration={filtered ? undefined : "inbox"} message={filtered ? "No announcements match these filters." : EMPTY_MESSAGES[filter.view]} />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {items.map((a) => (
              <Item key={a.id} a={a} returnTo={returnTo} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
