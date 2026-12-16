import Link from "next/link";
import { History, NotebookPen, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { UNDERSTANDING_LEVELS, type UnderstandingLevel } from "@/lib/learning-spaces";
import { deleteTopicAction } from "./actions";
import { AddTopicForm, RenameTopicForm, UnderstandingForm } from "./forms";
import { AIBadge } from "@/components/ai-badge";
import { UnderstandingBadge } from "./parts";

// The topic outline card, shared by Learning Space pages (L2) and course pages (L3).

// `origin: "AI"`: added from an AI suggestion and not renamed since (A4); shown with the AI label.
type TopicRow = { id: string; name: string; understanding: UnderstandingLevel; origin?: "USER" | "AI" };
type OutlineTopic = TopicRow & { children: TopicRow[] };

const small = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground";

function TopicItem({ topic, isSub }: { topic: TopicRow; isSub?: boolean }) {
  return (
    <div className="space-y-2 py-2.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex min-w-0 flex-wrap items-center gap-2">
          <span className={isSub ? "text-sm" : "font-medium"}>{topic.name}</span>
          {topic.origin === "AI" && <AIBadge srLabel="Suggested by AI" />}
          <UnderstandingBadge level={topic.understanding} />
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <UnderstandingForm key={`${topic.id}-${topic.understanding}`} id={topic.id} name={topic.name} value={topic.understanding} />
          <Link href={`/journal/new?topic=${topic.id}`} className={small}>
            <NotebookPen className="size-3.5" />
            <span className="sr-only">Record learning about {topic.name}</span>
          </Link>
          <Link href={`/journal/topics/${topic.id}`} className={small}>
            <History className="size-3.5" />
            <span className="sr-only">History of {topic.name}</span>
          </Link>
          <ConfirmSubmit
            action={deleteTopicAction}
            fields={{ id: topic.id }}
            confirmMessage={isSub ? `Delete the subtopic "${topic.name}"?` : `Delete "${topic.name}" and its subtopics?`}
            className={`${small} hover:text-danger`}
          >
            <Trash2 className="size-3.5" />
            <span className="sr-only">Delete topic: {topic.name}</span>
          </ConfirmSubmit>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">
          Rename<span className="sr-only"> topic: {topic.name}</span>
        </summary>
        <div className="mt-2 max-w-lg">
          <RenameTopicForm id={topic.id} name={topic.name} />
        </div>
      </details>
    </div>
  );
}

export function TopicOutline({
  scope,
  topics,
  description,
  emptyMessage,
}: {
  scope: { kind: "space" | "course"; id: string };
  topics: OutlineTopic[];
  description: string;
  emptyMessage: string;
}) {
  const all = topics.flatMap((t) => [t, ...t.children]);
  const counts = Object.fromEntries(UNDERSTANDING_LEVELS.map(([v]) => [v, all.filter((t) => t.understanding === v).length])) as Record<UnderstandingLevel, number>;
  return (
    <Card title="Topics" description={description}>
      {all.length > 0 && (
        <p className="mb-3 text-xs text-muted-foreground tabular-nums">
          {all.length} {all.length === 1 ? "topic" : "topics"}
          {UNDERSTANDING_LEVELS.filter(([v]) => counts[v] > 0)
            .map(([v, label]) => ` · ${counts[v]} ${label.toLowerCase()}`)
            .join("")}
        </p>
      )}
      {topics.length === 0 ? (
        <EmptyState message={emptyMessage} />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border px-3">
          {topics.map((t) => (
            <li key={t.id}>
              <TopicItem topic={t} />
              {t.children.length > 0 && (
                <ul aria-label={`Subtopics of ${t.name}`} className="mb-2 ml-2 border-l-2 border-border pl-4">
                  {t.children.map((c) => (
                    <li key={c.id}>
                      <TopicItem topic={c} isSub />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">What the levels mean</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
          {UNDERSTANDING_LEVELS.map(([v, , text]) => (
            <div key={v} className="contents">
              <dt>
                <UnderstandingBadge level={v} />
              </dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </details>
      <div className="mt-5 border-t border-border pt-4">
        <h4 className="mb-3 text-sm font-semibold">Add a topic</h4>
        <AddTopicForm scope={scope} parents={topics.map((t) => ({ id: t.id, name: t.name }))} />
      </div>
    </Card>
  );
}
