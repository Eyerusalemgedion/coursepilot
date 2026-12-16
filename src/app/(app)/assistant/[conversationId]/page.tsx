import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { AIBadge } from "@/components/ai-badge";
import { buttonStyles } from "@/components/ui/button-styles";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { getAIStatus } from "@/modules/ai/service";
import { deleteConversationAction } from "@/modules/assistant/actions";
import { AskForm } from "@/modules/assistant/ask-form";
import { ConversationIdSchema, RECORD_LABELS, recordHref, splitCitations } from "@/modules/assistant/schema";
import { getConversation, type ChatMessage } from "@/modules/assistant/service";
import { listSuggestionsForConversation, type SuggestionView } from "@/modules/suggestions/service";
import { DecideForm, UndoForm } from "@/modules/suggestions/suggestion-parts";
import { label, Sentence, Why } from "@/modules/suggestions/views";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Assistant conversation" };

export default async function ConversationPage({ params }: PageProps<"/assistant/[conversationId]">) {
  const user = await requireUser();
  const { conversationId } = await params;
  const id = ConversationIdSchema.safeParse(conversationId);
  if (!id.success) notFound();
  const [conversation, ai, suggestions] = await Promise.all([getConversation(user.id, id.data), getAIStatus(user.id), listSuggestionsForConversation(user.id, id.data)]);
  if (!conversation) notFound();
  const back = `/assistant/${conversation.id}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/assistant" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" />
          All conversations
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{conversation.title}</h1>
      </div>

      <ol className="space-y-4" aria-label="Conversation">
        {conversation.messages.map((m) =>
          m.role === "USER" ? (
            <li key={m.id} id={`m-${m.id}`} className="ml-auto max-w-2xl rounded-xl bg-surface-muted px-4 py-3">
              <p className="mb-1 text-xs font-medium text-muted-foreground">You asked</p>
              <p className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{m.content}</p>
            </li>
          ) : (
            <li key={m.id} id={`m-${m.id}`} className="max-w-3xl scroll-mt-20 rounded-xl border border-border bg-surface p-4 shadow-sm">
              <Answer m={m} />
              <Proposals items={suggestions.get(m.id) ?? []} returnTo={back} />
            </li>
          ),
        )}
      </ol>

      <section aria-labelledby="follow-up-heading" className="max-w-3xl rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h2 id="follow-up-heading" className="mb-3 text-lg font-semibold">Ask a follow-up</h2>
        {ai.configured && ai.enabled ? (
          <AskForm conversationId={conversation.id} label="Your follow-up question" />
        ) : (
          <p className="text-sm text-muted-foreground">
            AI is off. <Link href="/settings#ai-heading" className="font-medium text-primary hover:underline">Turn it on in Settings</Link> to ask more.
          </p>
        )}
      </section>

      <ConfirmSubmit
        action={deleteConversationAction}
        fields={{ id: conversation.id }}
        confirmMessage="Delete this conversation? Its questions and answers are removed. Suggestions it made stay on the Suggestions page."
        className={buttonStyles.ghost}
      >
        <Trash2 className="size-4" />
        Delete conversation
      </ConfirmSubmit>
    </div>
  );
}

/** An answer with its [n] markers as links to the sources, then the sources list. */
function Answer({ m }: { m: ChatMessage }) {
  const byN = new Map(m.citations.map((c) => [c.n, c]));
  return (
    <div className="space-y-3">
      <AIBadge srLabel="Answer written by AI" />
      {m.status === "NOT_FOUND" ? (
        <p className="text-sm">
          {m.content} <span className="text-muted-foreground">Try other words, or check the Journal&apos;s <Link href="/journal/search" className="font-medium text-primary hover:underline">Search</Link>.</span>
        </p>
      ) : (
        <p className="whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">
          {splitCitations(m.content).map((part, i) => {
            if ("text" in part) return <span key={i}>{part.text}</span>;
            const c = byN.get(part.n);
            if (!c || !c.exists) return <sup key={i} className="text-muted-foreground">[{part.n}]</sup>;
            return (
              <sup key={i}>
                <Link href={recordHref(c)} className="font-medium text-primary hover:underline" aria-label={`Source ${c.n}: ${c.title}`}>
                  [{c.n}]
                </Link>
              </sup>
            );
          })}
        </p>
      )}
      {m.citations.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sources</h3>
          <ol className="mt-1 space-y-1 text-sm">
            {m.citations.map((c) => (
              <li key={c.n} className="flex gap-2">
                <span className="text-muted-foreground tabular-nums">{c.n}.</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="text-muted-foreground">{RECORD_LABELS[c.type]}: </span>
                  {c.exists ? (
                    <Link href={recordHref(c)} className="font-medium text-primary hover:underline">{c.title}</Link>
                  ) : (
                    <span>
                      {c.title} <span className="text-muted-foreground">(deleted)</span>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Links the assistant proposed with this answer: decide here, or Undo one it added on its own. */
function Proposals({ items, returnTo }: { items: SuggestionView[]; returnTo: string }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-4 space-y-2 border-t border-border pt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Suggested links</h3>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-sm">
              <Sentence s={s} />
              {s.status !== "PROPOSED" && <span className="text-muted-foreground"> ({STATUS_TEXT[s.autoRun && s.status === "ACCEPTED" ? "AUTO" : s.status] ?? s.status.toLowerCase()})</span>}
            </p>
            <Why s={s} />
            {s.status === "PROPOSED" && !s.missing && <DecideForm id={s.id} returnTo={returnTo} acceptLabel="Add link" />}
            {s.canUndo && <UndoForm id={s.id} label={label(s)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATUS_TEXT: Record<string, string> = { ACCEPTED: "added", AUTO: "added by AI, you can undo it", DISMISSED: "dismissed", UNDONE: "undone", FAILED: "couldn't be done" };
