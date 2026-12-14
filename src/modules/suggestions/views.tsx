import Link from "next/link";
import type { ReactNode } from "react";
import { AIBadge } from "@/components/ai-badge";
import { Badge } from "@/components/ui/card";
import { PROPOSED_BY_AI } from "./schema";
import type { SuggestionView } from "./service";

// How a suggestion is described, shared by the Suggestions page and the cards
// that show suggestions in context (A3/A4, ADR-044). Server components.

const INBOX_VERB: Record<string, string> = { ADD_ASSIGNMENT: "an assignment", ADD_EXAM: "an exam", ADD_TASK: "a to-do" };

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
export function Sentence({ s }: { s: SuggestionView }) {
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

export function label(s: SuggestionView) {
  if (s.kind === "LINK_RESOURCE_TOPIC") return `link ${s.resource?.title ?? "item"} to ${s.topic?.name ?? "topic"}`;
  if (s.kind === "LINK_ACTIVITY_TOPIC") return `add ${s.topic?.name ?? "topic"} to ${s.activity?.title ?? "entry"}`;
  if (s.kind === "CREATE_TOPIC") return `add topic ${s.topic?.name ?? ""}`;
  return `add from ${s.announcement?.title ?? "announcement"}`;
}

/** Where the result of a decided suggestion can be seen. */
export function resultHref(s: SuggestionView): string | null {
  if (s.missing) return null;
  if (s.kind === "LINK_RESOURCE_TOPIC") return `/library/${s.resource!.id}`;
  if (s.kind === "LINK_ACTIVITY_TOPIC") return `/journal/${s.activity!.id}`;
  if (s.kind === "CREATE_TOPIC") return s.scope ? (s.scope.kind === "space" ? `/learn/${s.scope.id}` : `/academic/courses/${s.scope.id}`) : null;
  return s.announcement ? `/inbox/${s.announcement.id}` : null;
}

export function Why({ s }: { s: SuggestionView }) {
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

export function Source({ s }: { s: SuggestionView }) {
  return s.proposedBy === PROPOSED_BY_AI ? <AIBadge /> : <Badge>Inbox rules</Badge>;
}

