import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AIBadge } from "@/components/ai-badge";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";
import { listCourses } from "@/modules/courses/service";
import { SuggestionForm } from "@/modules/inbox/suggestion-form";
import type { SuggestionPayload } from "@/lib/inbox/suggest";
import { getProfile } from "@/modules/profile/service";
import { batchMessage, PROPOSED_BY_AI } from "@/modules/suggestions/schema";
import { listSuggestions, type SuggestionView } from "@/modules/suggestions/service";
import { BatchBar, DecideForm, SeeIt, SelectBox, UndoForm } from "@/modules/suggestions/suggestion-parts";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Suggestions" };

// One place for everything CoursePilot proposes (A3, ADR-044): Inbox rules'
// suggestions and AI ones. Nothing here has happened yet, except under
// "Done by AI", which lists link additions AI made on its own when the
// student chose "Auto for low-risk", each with Undo.

const AUTONOMY_TEXT: Record<string, string> = {
  SUGGEST_ONLY: "Suggest only: nothing AI suggests happens until you accept it here.",
  ASK_EACH_TIME: "Ask each time: nothing AI suggests happens until you accept it.",
  AUTO_LOW_RISK: "Auto for low-risk: AI adds links between your items on its own and lists them under “Done by AI” with Undo. Everything else waits here.",
};

const INBOX_VERB: Record<string, string> = { ADD_ASSIGNMENT: "an assignment", ADD_EXAM: "an exam", ADD_TASK: "a to-do" };

const DONE_MESSAGES: Record<string, string> = {
  accepted: "Done. It's listed under “Recently decided”.",
  dismissed: "Dismissed. Nothing was changed.",
};

function Strong({ children }: { children: ReactNode }) {
  return <strong className="font-semibold">{children}</strong>;
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-primary hover:underline">
      {children}
    </Link>
  );
}

/** One plain sentence for what the suggestion does. */
function Sentence({ s }: { s: SuggestionView }) {
  if (s.missing) return <>Part of this suggestion no longer exists (it was deleted).</>;
  switch (s.kind) {
    case "LINK_RESOURCE_TOPIC":
      return (
        <>
          Link the Library item <A href={`/library/${s.resource!.id}`}>{s.resource!.title}</A> to the topic <Strong>{s.topic!.name}</Strong>
        </>
      );
    case "LINK_ACTIVITY_TOPIC":
      return (
        <>
          Add the topic <Strong>{s.topic!.name}</Strong> to the journal entry <A href={`/journal/${s.activity!.id}`}>{s.activity!.title}</A>
        </>
      );
    case "CREATE_TOPIC":
      return (
        <>
          Add the topic <Strong>{s.topic!.name}</Strong> to{" "}
          <A href={s.scope!.kind === "space" ? `/learn/${s.scope!.id}` : `/academic/courses/${s.scope!.id}`}>{s.scope!.label}</A>
        </>
      );
    default:
      return (
        <>
          Add {INBOX_VERB[s.kind]} from the Inbox announcement{" "}
          {s.announcement ? <A href={`/inbox/${s.announcement.id}`}>{s.announcement.title}</A> : "that was deleted"}
        </>
      );
  }
}

function label(s: SuggestionView) {
  if (s.kind === "LINK_RESOURCE_TOPIC") return `link ${s.resource?.title ?? "item"} to ${s.topic?.name ?? "topic"}`;
  if (s.kind === "LINK_ACTIVITY_TOPIC") return `add ${s.topic?.name ?? "topic"} to ${s.activity?.title ?? "entry"}`;
  if (s.kind === "CREATE_TOPIC") return `add topic ${s.topic?.name ?? ""}`;
  return `add from ${s.announcement?.title ?? "announcement"}`;
}

/** Where the result of a decided suggestion can be seen. */
function resultHref(s: SuggestionView): string | null {
  if (s.missing) return null;
  if (s.kind === "LINK_RESOURCE_TOPIC") return `/library/${s.resource!.id}`;
  if (s.kind === "LINK_ACTIVITY_TOPIC") return `/journal/${s.activity!.id}`;
  if (s.kind === "CREATE_TOPIC") return s.scope ? (s.scope.kind === "space" ? `/learn/${s.scope.id}` : `/academic/courses/${s.scope.id}`) : null;
  return s.announcement ? `/inbox/${s.announcement.id}` : null;
}

function Why({ s }: { s: SuggestionView }) {
  if (!s.reason && !s.quote) return null;
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      {s.reason && <p>{s.reason}</p>}
      {s.quote && (
        <blockquote className="border-l-2 border-border pl-3">
          <span className="sr-only">From your text: </span>&ldquo;{s.quote}&rdquo;
        </blockquote>
      )}
    </div>
  );
}

function Source({ s }: { s: SuggestionView }) {
  return s.proposedBy === PROPOSED_BY_AI ? <AIBadge /> : <Badge>Inbox rules</Badge>;
}

const STATUS_LABELS: Record<string, string> = { ACCEPTED: "Accepted", DISMISSED: "Dismissed", UNDONE: "Undone", FAILED: "Couldn't be done" };

export default async function SuggestionsPage({ searchParams }: PageProps<"/suggestions">) {
  const user = await requireUser();
  const params = await searchParams;
  const done = params.done;
  const [{ pending, doneByAI, failed, recent }, profile, courses] = await Promise.all([listSuggestions(user.id), getProfile(user.id), listCourses(user.id)]);
  const tz = profile.timezone;
  const courseOptions = courses.map((c) => ({ id: c.id, label: c.code ? `${c.code} · ${c.title}` : c.title }));
  const doneMessage = done === "batch" ? batchMessage(params) : typeof done === "string" ? DONE_MESSAGES[done] : undefined;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Suggestions</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Changes CoursePilot proposes, from your Inbox and from AI. Nothing here has happened yet: accept, change or dismiss each one.
        </p>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Your AI setting is <span className="font-medium text-foreground">{AUTONOMY_TEXT[profile.aiAutonomy]}</span>{" "}
          <Link href="/settings" className="font-medium text-primary hover:underline">Change it in Settings</Link>. Deleting things and changes to your courses, results, fees or deadlines always need you.
        </p>
      </header>

      {doneMessage && <FormAlert tone="success">{doneMessage}</FormAlert>}

      <section aria-labelledby="pending-heading" className="space-y-3">
        <h2 id="pending-heading" className="text-lg font-semibold">Waiting for you</h2>
        {pending.length === 0 ? (
          <EmptyState
            illustration="inbox"
            message="Nothing waits for you. Suggestions from your Inbox (like an assignment found in an announcement) and from AI (like a topic for a Library item) will appear here."
          />
        ) : (
          <>
            <BatchBar count={pending.length} />
            <ul className="space-y-3">
              {pending.map((s) => (
                <li key={s.id} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <SelectBox id={s.id} label={label(s)} />
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="space-y-1.5">
                        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Source s={s} />
                          {s.riskLevel === "LOW" && <Badge>Link only</Badge>}
                          <span>Suggested {formatDateTime(s.createdAt, tz)}</span>
                        </p>
                        <p className="text-sm">
                          <Sentence s={s} />
                        </p>
                        <Why s={s} />
                      </div>
                      {s.kind === "ADD_ASSIGNMENT" || s.kind === "ADD_EXAM" || s.kind === "ADD_TASK" ? (
                        <SuggestionForm
                          suggestion={{ id: s.id, kind: s.kind, payload: s.payload as unknown as SuggestionPayload }}
                          courses={courseOptions}
                          returnTo="/suggestions"
                        />
                      ) : s.missing ? (
                        <DecideForm id={s.id} acceptLabel="Try anyway" />
                      ) : (
                        <DecideForm
                          id={s.id}
                          topicName={s.kind === "CREATE_TOPIC" ? s.topic!.name : undefined}
                          acceptLabel={s.kind === "CREATE_TOPIC" ? "Add topic" : "Add link"}
                        />
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {(doneByAI.length > 0 || profile.aiAutonomy === "AUTO_LOW_RISK") && (
        <section aria-labelledby="done-by-ai-heading" className="space-y-3">
          <div>
            <h2 id="done-by-ai-heading" className="text-lg font-semibold">Done by AI</h2>
            <p className="text-sm text-muted-foreground">Links AI added on its own in the last 30 days. Undo removes the link and nothing else.</p>
          </div>
          {doneByAI.length === 0 ? (
            <EmptyState message="Nothing yet. When AI adds a link on its own, it shows here with Undo." />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {doneByAI.map((s) => (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <AIBadge />
                      <span>{s.executedAt ? formatDateTime(s.executedAt, tz) : ""}</span>
                      {s.status === "UNDONE" && <Badge>Undone</Badge>}
                    </p>
                    <p className="text-sm">
                      <Sentence s={s} />
                    </p>
                    <Why s={s} />
                  </div>
                  {s.canUndo && <UndoForm id={s.id} label={label(s)} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {failed.length > 0 && (
        <section aria-labelledby="failed-heading" className="space-y-3">
          <div>
            <h2 id="failed-heading" className="text-lg font-semibold">Couldn&rsquo;t be done</h2>
            <p className="text-sm text-muted-foreground">Something these referred to was deleted or changed, so nothing was changed.</p>
          </div>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {failed.map((s) => (
              <li key={s.id} className="space-y-1 p-4 text-sm">
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Source s={s} />
                </p>
                <p>
                  <Sentence s={s} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="recent-heading" className="space-y-3">
          <h2 id="recent-heading" className="text-lg font-semibold">Recently decided</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {recent.map((s) => {
              const href = s.status === "ACCEPTED" ? resultHref(s) : null;
              return (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Source s={s} />
                      <Badge>{STATUS_LABELS[s.status] ?? s.status}</Badge>
                    </p>
                    <p className="text-sm">
                      <Sentence s={s} />
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    {href && <SeeIt href={href} />}
                    {s.canUndo && <UndoForm id={s.id} label={label(s)} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
