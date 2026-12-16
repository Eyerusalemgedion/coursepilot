import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";
import { getAIStatus } from "@/modules/ai/service";
import { AskForm } from "@/modules/assistant/ask-form";
import { listConversations } from "@/modules/assistant/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Assistant" };

// "Ask my history" (A5, ADR-046): questions about the student's own records,
// answered by AI with links to the records it used.

export default async function AssistantPage({ searchParams }: PageProps<"/assistant">) {
  const user = await requireUser();
  const params = await searchParams;
  const [ai, conversations, profile] = await Promise.all([getAIStatus(user.id), listConversations(user.id), getProfile(user.id)]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Assistant</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Ask about your own learning: what you studied, what confused you, what your notes say. The AI searches your Journal, Library and topics, answers from
          what it finds, and links every source. If your records don&apos;t answer the question, it says so instead of guessing.
        </p>
      </header>

      {params.deleted === "1" && <FormAlert tone="success">Conversation deleted.</FormAlert>}

      <section aria-labelledby="ask-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h2 id="ask-heading" className="mb-3 text-lg font-semibold">New question</h2>
        {!ai.configured ? (
          <p className="text-sm text-muted-foreground">AI isn&apos;t set up on this server yet, so the Assistant can&apos;t answer questions.</p>
        ) : !ai.enabled ? (
          <p className="text-sm text-muted-foreground">
            AI is off. <Link href="/settings#ai-heading" className="font-medium text-primary hover:underline">Turn it on in Settings</Link> to ask questions. Settings
            explains what is sent and to whom.
          </p>
        ) : (
          <AskForm label="Your question" />
        )}
      </section>

      <section aria-labelledby="conversations-heading" className="space-y-3">
        <h2 id="conversations-heading" className="text-lg font-semibold">Your conversations</h2>
        {conversations.length === 0 ? (
          <EmptyState illustration="studies" message="No conversations yet. Questions you ask, with their answers and sources, are kept here until you delete them." />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {conversations.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <Link href={`/assistant/${c.id}`} className="min-w-0 font-medium text-primary hover:underline">
                  {c.title}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {c._count.messages === 1 ? "1 question" : `${c._count.messages} questions`} · {formatDateTime(c.updatedAt, profile.timezone)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
