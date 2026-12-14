"use client";

import { useActionState } from "react";
import Link from "next/link";
import { RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { AIBadge } from "@/components/ai-badge";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form";
import { summaryAction, type SummaryActionState } from "./actions";

type Props = {
  resourceId: string;
  aiEnabled: boolean;
  // Why this entry can't be summarized, or null when it can.
  unavailable: string | null;
  summary: {
    summary: string;
    keyPoints: { point: string; quote: string }[];
    droppedPoints: number;
    partial: boolean;
    model: string;
    createdAt: string;
    stale: boolean;
  } | null;
};

// "AI summary" on a Library entry (A2, ADR-043). Shown only when AI is set up
// on the server. Everything here that the AI wrote carries the AI label, and
// every key point shows the quote from the student's text that backs it.
export function SummaryCard({ resourceId, aiEnabled, unavailable, summary }: Props) {
  const [message, act, pending] = useActionState<SummaryActionState, FormData>(summaryAction, undefined);

  return (
    <section aria-labelledby="ai-summary-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <header className="mb-3 space-y-0.5">
        <div className="flex items-center gap-2">
          <h3 id="ai-summary-heading" className="text-sm font-semibold">AI summary</h3>
          {summary && <AIBadge />}
        </div>
        <p className="text-xs text-muted-foreground">
          {summary
            ? `Made by ${summary.model} on ${summary.createdAt}. Each point shows the words from your text it is based on.`
            : "On request only. Each key point must quote your text, or it is left out."}
        </p>
      </header>

      {message && <FormAlert tone={message.ok ? "success" : "error"}>{message.ok ? message.data : message.error}</FormAlert>}

      {summary && (
        <div className="mt-3 space-y-4">
          {summary.stale && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">The text of this entry changed after this summary was made, so it may be out of date.</p>
          )}
          {summary.partial && (
            <p className="text-sm text-muted-foreground">Summary of the first part only: CoursePilot reads up to 20,000 characters of a file.</p>
          )}
          <p className="whitespace-pre-line text-sm leading-relaxed">{summary.summary}</p>
          <ol className="space-y-3">
            {summary.keyPoints.map((p, i) => (
              <li key={i} className="text-sm">
                <p className="font-medium">{p.point}</p>
                <blockquote className="mt-1 border-l-2 border-border pl-3 text-muted-foreground">
                  <span className="sr-only">From your text: </span>&ldquo;{p.quote}&rdquo;
                </blockquote>
              </li>
            ))}
          </ol>
          {summary.droppedPoints > 0 && (
            <p className="text-xs text-muted-foreground">
              {summary.droppedPoints} {summary.droppedPoints === 1 ? "point was" : "points were"} left out because the quote given wasn&rsquo;t found in your text.
            </p>
          )}
          <p className="text-xs text-muted-foreground">A summary doesn&rsquo;t change what you&rsquo;ve recorded about your understanding.</p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {unavailable ? (
          <p className="text-sm text-muted-foreground">{unavailable}</p>
        ) : !aiEnabled ? (
          <p className="text-sm text-muted-foreground">
            AI is off for your account. <Link href="/settings#ai-heading" className="font-medium text-primary hover:underline">Turn it on in Settings</Link> to summarize this entry.
          </p>
        ) : (
          <form action={act}>
            <input type="hidden" name="id" value={resourceId} />
            <input type="hidden" name="intent" value="summarize" />
            <button type="submit" disabled={pending} className={summary ? buttonStyles.secondary : buttonStyles.primary}>
              {summary ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}
              {pending ? "Working…" : summary ? "Regenerate" : "Summarize with AI"}
            </button>
          </form>
        )}
        {summary && (
          <form action={act}>
            <input type="hidden" name="id" value={resourceId} />
            <input type="hidden" name="intent" value="delete" />
            <button type="submit" disabled={pending} className={`${buttonStyles.ghost} hover:text-danger`}>
              <Trash2 className="size-4" />
              Delete summary
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
