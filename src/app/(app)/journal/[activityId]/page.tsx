import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Pencil, StepForward, StickyNote, Trash2 } from "lucide-react";
import { ActivityTypeTile, activityTypeLabel } from "@/components/journal/activity-type";
import { SpaceTile } from "@/components/learning/space-icon";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { formatDuration, formatOccurredAt } from "@/lib/journal";
import { UNDERSTANDING_LABELS } from "@/lib/learning-spaces";
import { deleteActivityAction } from "@/modules/journal/actions";
import { QuestionBlock } from "@/modules/journal/question-block";
import { getActivity } from "@/modules/journal/service";
import { UnderstandingBadge } from "@/modules/learning/parts";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/journal/[activityId]">): Promise<Metadata> {
  const user = await requireUser();
  const a = await getActivity(user.id, (await params).activityId);
  return { title: a ? a.title : "Not found" };
}

const courseName = (c: { title: string; code: string | null }) => (c.code ? `${c.code} ${c.title}` : c.title);

export default async function ActivityPage({ params }: PageProps<"/journal/[activityId]">) {
  const user = await requireUser();
  const [a, profile] = await Promise.all([getActivity(user.id, (await params).activityId), getProfile(user.id)]);
  if (!a) notFound();
  const reflection = [
    ["What I learned", a.learned],
    ["What I practiced", a.practiced],
    ["What confused me", a.confusedBy],
    ["What's next", a.nextSteps],
  ].filter((r): r is [string, string] => !!r[1]);
  // The entry it continues is always the student's (checked on save); the userId check is belt and braces.
  const continues = a.continues && a.continues.userId === user.id ? a.continues : null;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Journal", href: "/journal" }, { label: a.title }]} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ActivityTypeTile type={a.type} />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight break-words">{a.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {activityTypeLabel(a.type)} · <time dateTime={a.occurredAt.toISOString()}>{formatOccurredAt(a.occurredAt, a.hasTime, profile.timezone)}</time>
                {a.durationMinutes ? ` · ${formatDuration(a.durationMinutes)}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            <Link href={`/journal/new?continue=${a.id}`} className={buttonStyles.primary}>
              <StepForward className="size-4" />
              Continue
            </Link>
            <Link href={`/journal/${a.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit
            </Link>
            <ConfirmSubmit
              action={deleteActivityAction}
              fields={{ id: a.id }}
              confirmMessage={`Delete the entry "${a.title}"? This can't be undone. Its topics, Library entries and any understanding levels you set stay.`}
              className={`${buttonStyles.ghost} hover:text-danger`}
            >
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </div>
      </div>

      {(a.course || a.learningSpace) && (
        <div className="flex flex-wrap gap-2">
          {a.learningSpace && (
            <Link href={`/learn/${a.learningSpace.id}`} className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted">
              <SpaceTile icon={a.learningSpace.icon} color={a.learningSpace.color} size="sm" />
              {a.learningSpace.title}
            </Link>
          )}
          {a.course && (
            <Link href={`/academic/courses/${a.course.id}`} className="inline-flex items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-muted">
              {courseName(a.course)}
            </Link>
          )}
        </div>
      )}

      {(continues || a.continuedBy.length > 0) && (
        <div className="space-y-1 text-sm">
          {continues && (
            <p>
              <span className="text-muted-foreground">Continues </span>
              <Link href={`/journal/${continues.id}`} className="font-medium text-primary hover:underline">{continues.title}</Link>
            </p>
          )}
          {a.continuedBy.length > 0 && (
            <p>
              <span className="text-muted-foreground">Continued in </span>
              {a.continuedBy.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/journal/${c.id}`} className="font-medium text-primary hover:underline">{c.title}</Link>
                </span>
              ))}
            </p>
          )}
        </div>
      )}

      {a.description && (
        <Card title="Description">
          <p className="text-sm whitespace-pre-line">{a.description}</p>
        </Card>
      )}

      <Card title="Reflection">
        {reflection.length > 0 ? (
          <dl className="space-y-3 text-sm">
            {reflection.map(([label, text]) => (
              <div key={label}>
                <dt className="font-medium">{label}</dt>
                <dd className="mt-0.5 whitespace-pre-line text-muted-foreground">
                  {text}
                  {label === "What confused me" && (
                    <div className="mt-2 text-foreground">
                      <QuestionBlock q={a} timeZone={profile.timezone} showQuestion={false} />
                    </div>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            No reflection yet. <Link href={`/journal/${a.id}/edit`} className="font-medium text-primary hover:underline">Add one</Link> while you still remember.
          </p>
        )}
      </Card>

      <Card title="Topics">
        {a.topics.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {a.topics.map(({ topic: t }) => {
              const where = t.learningSpace ? { href: `/learn/${t.learningSpace.id}`, label: t.learningSpace.title } : t.course ? { href: `/academic/courses/${t.course.id}`, label: courseName(t.course) } : null;
              return (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <Link href={`/journal/topics/${t.id}`} className="block truncate text-sm font-medium hover:underline">
                      {t.parent ? `${t.parent.name} › ` : ""}
                      {t.name}
                    </Link>
                    {where && <p className="truncate text-xs text-muted-foreground">{where.label}</p>}
                  </div>
                  <UnderstandingBadge level={t.understanding} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No topics linked.</p>
        )}
        {a.understandingChanges.length > 0 && (
          <div className="mt-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Understanding changed with this entry</p>
            <ul className="space-y-1 text-sm">
              {a.understandingChanges.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{c.topic.name}:</span>
                  <span>{c.from ? UNDERSTANDING_LABELS[c.from] : "Not set"}</span>
                  <ArrowRight className="size-3.5" />
                  <span className="sr-only">to</span>
                  <span>{UNDERSTANDING_LABELS[c.to]}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card
        title="Library entries and evidence"
        action={
          <Link href={`/library/new?type=NOTE&activity=${a.id}`} className={buttonStyles.secondary}>
            <StickyNote className="size-4" />
            Write a note
          </Link>
        }
      >
        {a.resources.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {a.resources.map(({ resource: r }) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                <ResourceTile type={r.type} mimeType={r.file?.mimeType} size="sm" />
                <div className="min-w-0">
                  <Link href={`/library/${r.id}`} className="block truncate text-sm font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{resourceMeta(r)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None linked. Write a note, or edit the entry to link Library entries or upload a file as evidence.</p>
        )}
      </Card>
    </div>
  );
}
