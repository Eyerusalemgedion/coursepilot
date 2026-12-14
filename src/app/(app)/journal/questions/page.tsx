import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActivityCard } from "@/components/journal/activity-list";
import { JournalTabs } from "@/components/journal/journal-tabs";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { QuestionBlock } from "@/modules/journal/question-block";
import { listQuestions, QUESTIONS_PAGE_SIZE } from "@/modules/journal/questions";
import { QuestionStatusSchema } from "@/modules/journal/schema";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Questions" };

// Questions (H6): every entry with "What confused me" is an open question
// until the student marks it resolved, optionally writing what they found out.
export default async function JournalQuestionsPage({ searchParams }: PageProps<"/journal/questions">) {
  const user = await requireUser();
  const status = QuestionStatusSchema.parse((await searchParams).status);
  const [{ items, counts }, profile] = await Promise.all([listQuestions(user.id, status), getProfile(user.id)]);
  const shown = status === "open" ? counts.open : counts.resolved;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Journal</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            What confused you, from your entries. A question stays open until you mark it resolved, so nothing you meant to look up gets lost.
          </p>
        </div>
        <Link href="/journal/new" className={buttonStyles.primary}>
          <Plus className="size-4" />
          Record learning
        </Link>
      </header>

      <JournalTabs current="questions" />

      <nav aria-label="Question status" className="flex gap-2">
        {(
          [
            ["open", "Open", counts.open],
            ["resolved", "Resolved", counts.resolved],
          ] as const
        ).map(([key, label, n]) => (
          <Link
            key={key}
            href={key === "open" ? "/journal/questions" : "/journal/questions?status=resolved"}
            aria-current={status === key ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-medium",
              status === key ? "border-primary bg-accent text-accent-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            {label} ({n})
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        status === "open" ? (
          <EmptyState
            message={counts.resolved > 0 ? "No open questions. Everything that confused you is resolved." : "No questions yet. When something confuses you, write it under “What confused me” in an entry and it will wait here until you resolve it."}
            actionLabel="Record learning"
            actionHref="/journal/new"
          />
        ) : (
          <EmptyState message="Nothing resolved yet. Mark an open question resolved once you have figured it out." />
        )
      ) : (
        <>
          <ol className="space-y-3">
            {items.map((a) => (
              <li key={a.id}>
                <ActivityCard a={a} timeZone={profile.timezone}>
                  <div className="pt-2">
                    <QuestionBlock q={a} timeZone={profile.timezone} />
                  </div>
                </ActivityCard>
              </li>
            ))}
          </ol>
          {shown > QUESTIONS_PAGE_SIZE && <p className="text-sm text-muted-foreground">Showing the {QUESTIONS_PAGE_SIZE} most recent of {shown}.</p>}
        </>
      )}
    </div>
  );
}
