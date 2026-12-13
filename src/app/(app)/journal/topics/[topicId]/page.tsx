import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, NotebookPen } from "lucide-react";
import { CompactActivityList } from "@/components/journal/activity-list";
import { SpaceTile } from "@/components/learning/space-icon";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatOccurredAt } from "@/lib/journal";
import { UNDERSTANDING_LABELS } from "@/lib/learning-spaces";
import { getTopicHistory, TOPIC_HISTORY_ENTRIES } from "@/modules/journal/topics";
import { UnderstandingBadge } from "@/modules/learning/parts";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/journal/topics/[topicId]">): Promise<Metadata> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const h = await getTopicHistory(user.id, (await params).topicId, profile.timezone);
  return { title: h ? `${h.topic.name}: history` : "Not found" };
}

export default async function TopicHistoryPage({ params }: PageProps<"/journal/topics/[topicId]">) {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const h = await getTopicHistory(user.id, (await params).topicId, profile.timezone);
  if (!h) notFound();
  const { topic: t, changes, entries, moreEntries, resources, confusions } = h;
  const tz = profile.timezone;
  const home = t.learningSpace
    ? { href: `/learn/${t.learningSpace.id}`, label: t.learningSpace.title, kind: "Learning Space" }
    : t.course
      ? { href: `/academic/courses/${t.course.id}`, label: t.course.code ? `${t.course.code} ${t.course.title}` : t.course.title, kind: "Course" }
      : null;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Journal", href: "/journal" }, { label: "Topics", href: "/journal/topics" }, { label: t.name }]} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {t.learningSpace && <SpaceTile icon={t.learningSpace.icon} color={t.learningSpace.color} size="lg" />}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight break-words">{t.name}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.parent && (
                  <>
                    Subtopic of <Link href={`/journal/topics/${t.parent.id}`} className="font-medium text-primary hover:underline">{t.parent.name}</Link>
                    {" · "}
                  </>
                )}
                {home && (
                  <>
                    {home.kind}: <Link href={home.href} className="font-medium text-primary hover:underline">{home.label}</Link>
                  </>
                )}
              </p>
              <p className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Understanding now</span>
                <UnderstandingBadge level={t.understanding} />
              </p>
            </div>
          </div>
          <Link href={`/journal/new?topic=${t.id}`} className={buttonStyles.primary}>
            <NotebookPen className="size-4" />
            Record learning
          </Link>
        </div>
      </div>

      <Card title="Understanding over time" description="Every level you set for this topic, oldest first. Only you change it, on the topic outline or from a journal entry.">
        <ol className="space-y-3 border-l-2 border-border pl-4">
          {changes.map((c, i) => (
            <li key={c.id} className="relative">
              <span className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full bg-primary" aria-hidden="true" />
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {c.from ? (
                  <>
                    <span className="text-muted-foreground">{UNDERSTANDING_LABELS[c.from]}</span>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                    <span className="sr-only">to</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{i === 0 && c.id.startsWith("start_") ? "Level when this history began:" : "Added at"}</span>
                )}
                <UnderstandingBadge level={c.to} />
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                <time dateTime={c.changedAt.toISOString()}>{formatOccurredAt(c.changedAt, false, tz)}</time>
                {c.activity && (
                  <>
                    {" · with "}
                    <Link href={`/journal/${c.activity.id}`} className="font-medium text-primary hover:underline">{c.activity.title}</Link>
                  </>
                )}
              </p>
            </li>
          ))}
        </ol>
      </Card>

      <Card
        title="Journal entries"
        description={t.children.length ? "About this topic or one of its subtopics, newest first." : "About this topic, newest first."}
        action={
          moreEntries ? (
            <Link href={`/journal?topic=${t.id}`} className="shrink-0 text-xs font-medium text-primary hover:underline">
              See all {`(more than ${TOPIC_HISTORY_ENTRIES})`}
            </Link>
          ) : undefined
        }
      >
        {entries.length > 0 ? (
          <CompactActivityList items={entries} timeZone={tz} />
        ) : (
          <EmptyState message="Nothing recorded about this topic yet." actionLabel="Record learning" actionHref={`/journal/new?topic=${t.id}`} />
        )}
      </Card>

      {confusions.length > 0 && (
        <Card title="What confused you" description="From your entries' “What confused me”. Marking these as resolved comes in a later update.">
          <ul className="space-y-3">
            {confusions.map((c) => (
              <li key={c.id} className="text-sm">
                <p className="whitespace-pre-line">{c.confusedBy}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <Link href={`/journal/${c.id}`} className="font-medium text-primary hover:underline">{c.title}</Link>
                  {" · "}
                  <time dateTime={c.occurredAt.toISOString()}>{formatOccurredAt(c.occurredAt, c.hasTime, tz)}</time>
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {t.children.length > 0 && (
        <Card title="Subtopics">
          <ul className="divide-y divide-border">
            {t.children.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/journal/topics/${c.id}`} className="truncate text-sm font-medium hover:underline">{c.name}</Link>
                <UnderstandingBadge level={c.understanding} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Library entries" description="Linked to this topic, or used in its journal entries.">
        {resources.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {resources.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                <ResourceTile type={r.type} mimeType={r.file?.mimeType} size="sm" />
                <div className="min-w-0">
                  <Link href={`/library/${r.id}`} className="block truncate text-sm font-medium hover:underline">{r.title}</Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {resourceMeta(r)} · {r.linked ? "Linked to this topic" : "Used in an entry"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None yet. Link Library entries to this topic from their page, or tick them when you record learning.</p>
        )}
      </Card>
    </div>
  );
}
