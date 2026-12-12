import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { SpaceTile } from "@/components/learning/space-icon";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly } from "@/lib/dates";
import { GoalProgress } from "@/modules/learning/parts";
import { listSpaces } from "@/modules/learning/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Learning Spaces" };

export default async function LearnPage() {
  const user = await requireUser();
  const [spaces, archived] = await Promise.all([listSpaces(user.id), listSpaces(user.id, { archived: true })]);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Learning Spaces</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            A space for each thing you learn on your own, with your goals and a topic outline. Saved resources join them in a later update.
          </p>
        </div>
        {spaces.length > 0 && (
          <Link href="/learn/new" className={buttonStyles.primary}>
            <Plus className="size-4" />
            New space
          </Link>
        )}
      </header>

      <section aria-labelledby="spaces-heading" className="space-y-3">
        <h2 id="spaces-heading" className="sr-only">Your spaces</h2>
        {spaces.length === 0 ? (
          <div className="space-y-4">
            <EmptyState illustration="spaces" message="No Learning Spaces yet. Create one for anything you learn outside your courses, like Web Development, English or Guitar." />
            <Link href="/learn/new" className={buttonStyles.primary}>
              <Plus className="size-4" />
              Create your first space
            </Link>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {spaces.map((s) => (
              <li key={s.id} className="relative flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm transition-colors hover:border-input">
                <div className="flex items-start gap-3">
                  <SpaceTile icon={s.icon} color={s.color} />
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {/* The link covers the whole card (after:inset-0) so the card is one click target. */}
                      <Link href={`/learn/${s.id}`} className="after:absolute after:inset-0 after:rounded-xl hover:underline">
                        {s.title}
                      </Link>
                    </h3>
                    {s.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{s.description}</p>}
                  </div>
                </div>
                <div className="mt-auto space-y-2">
                  <GoalProgress done={s.progress.done} total={s.progress.total} />
                  {s.topicCount > 0 && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {s.topicCount} {s.topicCount === 1 ? "topic" : "topics"}
                      {s.needsReview > 0 && <span className="text-warning"> · {s.needsReview} need{s.needsReview === 1 ? "s" : ""} review</span>}
                    </p>
                  )}
                  {s.nextGoal?.targetDate && (
                    <p className="truncate text-xs text-muted-foreground">
                      Next: {s.nextGoal.title} · <span className="tabular-nums">{formatDateOnly(s.nextGoal.targetDate)}</span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <section aria-labelledby="archived-heading" className="space-y-3">
          <h2 id="archived-heading" className="text-lg font-semibold">Archived</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface shadow-sm">
            {archived.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3">
                <SpaceTile icon={s.icon} color={s.color} size="sm" />
                <Link href={`/learn/${s.id}`} className="font-medium hover:underline">{s.title}</Link>
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {s.progress.done} of {s.progress.total} goals done
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
