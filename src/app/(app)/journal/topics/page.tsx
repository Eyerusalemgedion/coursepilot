import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { JournalTabs } from "@/components/journal/journal-tabs";
import { SpaceTile } from "@/components/learning/space-icon";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { formatOccurredAt } from "@/lib/journal";
import { needsPractice, PRACTICE_AFTER_DAYS } from "@/modules/journal/questions";
import { listTopicIndex } from "@/modules/journal/topics";
import { UnderstandingBadge } from "@/modules/learning/parts";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Journal topics" };

type TopicRow = Awaited<ReturnType<typeof listTopicIndex>>["spaces"][number]["topics"][number];

/** Main topics in order, each followed by its own subtopics. */
function outlineOrder(topics: TopicRow[]) {
  return topics.filter((t) => !t.parentId).flatMap((p) => [p, ...topics.filter((t) => t.parentId === p.id)]);
}

// Topics tab (H3): every topic, where it lives, how well you understand it, and
// how much of your journal is about it. Each opens its topic history. Topics
// that need practice (H6) are listed first.
export default async function JournalTopicsPage() {
  const user = await requireUser();
  const [index, profile, practice] = await Promise.all([listTopicIndex(user.id), getProfile(user.id), needsPractice(user.id)]);
  const groups = [
    ...index.spaces.map((s) => ({
      key: `space-${s.id}`,
      title: s.title,
      href: `/learn/${s.id}`,
      note: s.archivedAt ? "Archived Learning Space" : "Learning Space",
      tile: <SpaceTile icon={s.icon} color={s.color} size="sm" />,
      topics: outlineOrder(s.topics),
    })),
    ...index.courses.map((c) => ({
      key: `course-${c.id}`,
      title: c.code ? `${c.code} ${c.title}` : c.title,
      href: `/academic/courses/${c.id}`,
      note: c.status === "DROPPED" ? "Course (dropped)" : "Course",
      tile: null,
      topics: outlineOrder(c.topics),
    })),
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Journal</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Every topic from your spaces and courses. Open one to see how your understanding changed and everything you recorded about it.</p>
        </div>
        <Link href="/journal/new" className={buttonStyles.primary}>
          <Plus className="size-4" />
          Record learning
        </Link>
      </header>

      <JournalTabs current="topics" />

      {practice.length > 0 && (
        <section aria-labelledby="practice-heading" className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <h2 id="practice-heading" className="text-sm font-semibold">Needs practice</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Topics you marked &quot;Needs review&quot;, and topics that have been &quot;Studying&quot; for {PRACTICE_AFTER_DAYS} days or more with no Practiced entry in that time. Worked out from your own records only.
          </p>
          <ul className="mt-3 divide-y divide-border">
            {practice.map((t) => {
              const where = t.learningSpace ? t.learningSpace.title : t.course ? (t.course.code ? `${t.course.code} ${t.course.title}` : t.course.title) : "";
              return (
                <li key={t.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/journal/topics/${t.id}`} className="text-sm font-medium hover:underline">
                      {t.parent ? `${t.parent.name} › ` : ""}
                      {t.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {where} ·{" "}
                      {t.reason === "needs-review"
                        ? "You marked it Needs review"
                        : t.lastPracticed
                          ? `Last practiced ${formatOccurredAt(t.lastPracticed.occurredAt, t.lastPracticed.hasTime, profile.timezone)}`
                          : "Not practiced yet"}
                    </p>
                  </div>
                  <Link href={`/journal/new?topic=${t.id}&type=PRACTICED`} className={buttonStyles.secondary}>
                    Record practice<span className="sr-only"> for {t.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {groups.length === 0 ? (
        <EmptyState message="No topics yet. Add topics to a Learning Space or a course, then record what you learn about them." actionLabel="Open Learning Spaces" actionHref="/learn" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`${g.key}-heading`} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <header className="mb-3 flex items-center gap-3">
                {g.tile}
                <div className="min-w-0">
                  <h2 id={`${g.key}-heading`} className="truncate text-sm font-semibold">
                    <Link href={g.href} className="hover:underline">{g.title}</Link>
                  </h2>
                  <p className="text-xs text-muted-foreground">{g.note}</p>
                </div>
              </header>
              <ul className="divide-y divide-border">
                {g.topics.map((t) => (
                  <TopicItem key={t.id} t={t} isSub={!!t.parentId} timeZone={profile.timezone} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function TopicItem({ t, isSub, timeZone }: { t: TopicRow; isSub: boolean; timeZone: string }) {
  const last = t.activityLinks[0]?.activity;
  const count = t._count.activityLinks;
  return (
    <li className={`flex items-center justify-between gap-3 py-2 ${isSub ? "pl-5" : ""}`}>
      <div className="min-w-0">
        <Link href={`/journal/topics/${t.id}`} className={`block truncate hover:underline ${isSub ? "text-sm" : "text-sm font-medium"}`}>
          {t.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {count === 0 ? "Not in your journal yet" : `${count} ${count === 1 ? "entry" : "entries"} · last ${formatOccurredAt(last!.occurredAt, false, timeZone)}`}
        </p>
      </div>
      <UnderstandingBadge level={t.understanding} />
    </li>
  );
}
