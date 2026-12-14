import Link from "next/link";
import { AIBadge } from "@/components/ai-badge";
import type { SuggestionView } from "@/modules/suggestions/service";
import { DecideForm, UndoForm } from "@/modules/suggestions/suggestion-parts";
import { label, Sentence, Why } from "@/modules/suggestions/views";
import { RunSuggestions } from "./run-button";

type Props = {
  aiEnabled: boolean;
  returnTo: string;
  suggestions: { pending: SuggestionView[]; doneByAI: SuggestionView[] };
} & ({ mode: "topics"; scope: { kind: "space" | "course"; id: string } } | { mode: "matches"; resourceId: string });

// AI suggestions in context (A4, ADR-045): on a space or course page ("Suggest
// topics") and on a Library entry ("Find matching topics"). Shown only when AI
// is set up on the server. What waits here also waits on the Suggestions page.
export function AISuggestionsCard(props: Props) {
  const { aiEnabled, returnTo, suggestions } = props;
  const heading = props.mode === "topics" ? "Topic suggestions" : "Matching topics";
  const headingId = props.mode === "topics" ? "topic-suggestions-heading" : "matching-topics-heading";
  return (
    <section aria-labelledby={headingId} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <header className="mb-3 space-y-0.5">
        <h3 id={headingId} className="text-sm font-semibold">{heading}</h3>
        <p className="text-xs text-muted-foreground">
          {props.mode === "topics"
            ? "On request, AI reads the text of the Library entries linked here and suggests topics missing from your outline. Each one quotes your text; nothing is added until you accept."
            : "On request, AI reads this entry's text and suggests which of your topics it is about. Each one quotes the text."}
        </p>
      </header>

      {suggestions.pending.length > 0 && (
        <ul className="mb-4 space-y-3">
          {suggestions.pending.map((s) => (
            <li key={s.id} className="space-y-3 rounded-lg border border-border p-3">
              <div className="space-y-1.5">
                <AIBadge srLabel="Suggested by AI" />
                <p className="text-sm">
                  <Sentence s={s} />
                </p>
                <Why s={s} />
              </div>
              <DecideForm
                id={s.id}
                returnTo={returnTo}
                topicName={s.kind === "CREATE_TOPIC" && !s.missing ? s.topic!.name : undefined}
                acceptLabel={s.kind === "CREATE_TOPIC" ? "Add topic" : "Add link"}
              />
            </li>
          ))}
        </ul>
      )}

      {suggestions.doneByAI.length > 0 && (
        <div className="mb-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Done by AI</h4>
          <ul className="space-y-2">
            {suggestions.doneByAI.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-3">
                <p className="min-w-0 text-sm">
                  <Sentence s={s} />
                  {s.status === "UNDONE" && <span className="text-muted-foreground"> (undone)</span>}
                </p>
                {s.canUndo && <UndoForm id={s.id} label={label(s)} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      {aiEnabled ? (
        props.mode === "topics" ? (
          <RunSuggestions mode="topics" scope={props.scope} />
        ) : (
          <RunSuggestions mode="matches" resourceId={props.resourceId} />
        )
      ) : (
        <p className="text-sm text-muted-foreground">
          AI is off. <Link href="/settings#ai-heading" className="font-medium text-primary hover:underline">Turn it on in Settings</Link> to get suggestions.
        </p>
      )}
    </section>
  );
}
