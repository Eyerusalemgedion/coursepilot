import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { CompactActivityList } from "@/components/journal/activity-list";
import { SpaceTile } from "@/components/learning/space-icon";
import { RefreshWhileReading } from "@/components/library/refresh-while-reading";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Markdown } from "@/components/markdown";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { formatDateOnly, formatDateTime } from "@/lib/dates";
import { isImageType } from "@/lib/file-types";
import { shownTextStatus, TEXT_STATUS_LABELS, textStatusHint } from "@/lib/resources";
import { cn } from "@/lib/utils";
import { deleteResourceAction, retryReadingAction, unlinkResourceAction } from "@/modules/library/actions";
import { LinkTargetForm } from "@/modules/library/forms";
import { entriesUsingResource } from "@/modules/journal/service";
import { getResource, listLinkTargets } from "@/modules/library/service";
import { getProfile } from "@/modules/profile/service";
import { allTargetGroups } from "@/modules/library/targets";
import { requireUser } from "@/server/session";
import { getAIStatus } from "@/modules/ai/service";
import { summarySource, UNAVAILABLE_MESSAGES } from "@/modules/summaries/schema";
import { getSummary } from "@/modules/summaries/service";
import { SummaryCard } from "@/modules/summaries/summary-card";
import { listSuggestionsFor } from "@/modules/suggestions/service";
import { AISuggestionsCard } from "@/modules/topic-suggestions/ai-suggestions-card";


export async function generateMetadata({ params }: PageProps<"/library/[resourceId]">): Promise<Metadata> {
  const user = await requireUser();
  const r = await getResource(user.id, (await params).resourceId);
  return { title: r ? r.title : "Not found" };
}

export default async function ResourcePage({ params }: PageProps<"/library/[resourceId]">) {
  const user = await requireUser();
  const resourceId = (await params).resourceId;
  const [r, targets, entries, profile, ai, summary, suggestions] = await Promise.all([
    getResource(user.id, resourceId),
    listLinkTargets(user.id),
    entriesUsingResource(user.id, resourceId),
    getProfile(user.id),
    getAIStatus(user.id),
    getSummary(user.id, resourceId),
    listSuggestionsFor(user.id, { resourceId }),
  ]);
  if (!r) notFound();
  const linkedValues = new Set(r.links.map((l) => (l.learningSpaceId ? `space:${l.learningSpaceId}` : l.courseId ? `course:${l.courseId}` : `topic:${l.topicId}`)));
  const groups = allTargetGroups(targets, linkedValues);
  const isImage = !!r.file && isImageType(r.file.mimeType);
  const textStatus = r.textStatus ? shownTextStatus(r.textStatus, r.textUpdatedAt) : null;
  const source = summarySource({ ...r, isImage });
  const deleteMessage = r.file
    ? `Delete "${r.title}" and its file from your Library? This can't be undone. Your spaces, courses and topics stay.`
    : `Delete "${r.title}" from your Library? Its links are removed too; your spaces, courses and topics stay.`;

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: r.title }]} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ResourceTile type={r.type} mimeType={r.file?.mimeType} size="lg" />
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight break-words">{r.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{resourceMeta(r)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Saved {formatDateOnly(r.createdAt)} · Updated {formatDateOnly(r.updatedAt)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {r.url && (
              <a href={r.url} target="_blank" rel="noopener noreferrer" className={buttonStyles.primary}>
                <ExternalLink className="size-4" />
                Open<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            {r.file && (
              <a href={`/api/files/${r.file.id}`} download={r.file.originalName} className={buttonStyles.primary}>
                <Download className="size-4" />
                Download
              </a>
            )}
            <Link href={`/library/${r.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit
            </Link>
            <ConfirmSubmit action={deleteResourceAction} fields={{ id: r.id }} confirmMessage={deleteMessage} className={`${buttonStyles.ghost} hover:text-danger`}>
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </div>
      </div>

      {r.url && <p className="text-sm break-all text-muted-foreground">{r.url}</p>}

      {r.file && textStatus && (
        <Card title="File" description="Stored privately. Only you can open it.">
          {textStatus === "READING" && <RefreshWhileReading />}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Name</dt>
            <dd className="break-all">{r.file.originalName}</dd>
            <dt className="text-muted-foreground">Text</dt>
            <dd>
              <p role="status" className={cn("font-medium", textStatus === "FAILED" && "text-danger", textStatus === "READ" && "text-success")}>
                {TEXT_STATUS_LABELS[textStatus]}
              </p>
              <p className="text-xs text-muted-foreground">{textStatusHint(textStatus, isImage)}</p>
              {textStatus === "FAILED" && (
                <form action={retryReadingAction} className="mt-2">
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className={buttonStyles.secondary}>
                    <RotateCcw className="size-4" />
                    Try again
                  </button>
                </form>
              )}
            </dd>
          </dl>
          {isImage && (
            <figure className="mt-4">
              {/* The image comes from our own private file route, so next/image (which re-fetches without the session) isn't used. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/files/${r.file.id}`} alt={`Preview of ${r.title}`} className="max-h-[28rem] w-auto max-w-full rounded-lg border border-border bg-surface-muted object-contain" />
            </figure>
          )}
        </Card>
      )}

      {r.extractedText && (
        <Card title="Text from this file" description="Read without AI. Long files are cut after 20,000 characters.">
          <div className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-4 text-sm leading-relaxed" tabIndex={0} role="region" aria-label="Text from this file">
            {r.extractedText}
          </div>
        </Card>
      )}

      {r.description && (
        <Card title={r.type === "NOTE" ? "Note" : "Description"}>
          {r.type === "NOTE" ? <Markdown>{r.description}</Markdown> : <p className="whitespace-pre-line text-sm">{r.description}</p>}
        </Card>
      )}

      {ai.configured && (
        <SummaryCard
          resourceId={r.id}
          aiEnabled={ai.enabled}
          unavailable={source.ok ? null : UNAVAILABLE_MESSAGES[source.why]}
          summary={summary ? { ...summary, createdAt: formatDateTime(summary.createdAt, profile.timezone) } : null}
        />
      )}

      {ai.configured && <AISuggestionsCard mode="matches" resourceId={r.id} aiEnabled={ai.enabled} returnTo={`/library/${r.id}`} suggestions={suggestions} />}

      <Card title="Linked to" description="Spaces, courses and topics this entry belongs to. It exists once in your Library; links never copy it.">
        {r.links.length > 0 ? (
          <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
            {r.links.map((l) => {
              const label = l.learningSpace
                ? { href: `/learn/${l.learningSpace.id}`, text: l.learningSpace.title, kind: "Learning Space" }
                : l.course
                  ? { href: `/academic/courses/${l.course.id}`, text: l.course.code ? `${l.course.code} ${l.course.title}` : l.course.title, kind: "Course" }
                  : l.topic
                    ? {
                        href: l.topic.learningSpace ? `/learn/${l.topic.learningSpace.id}` : `/academic/courses/${l.topic.course?.id}`,
                        text: l.topic.name,
                        kind: `Topic in ${l.topic.learningSpace?.title ?? l.topic.course?.title}`,
                      }
                    : null;
              if (!label) return null;
              return (
                <li key={l.id} className="flex items-center gap-3 px-3 py-2">
                  {l.learningSpace && <SpaceTile icon={l.learningSpace.icon} color={l.learningSpace.color} size="sm" />}
                  <div className="min-w-0 flex-1">
                    <Link href={label.href} className="block truncate text-sm font-medium hover:underline">{label.text}</Link>
                    <p className="text-xs text-muted-foreground">{label.kind}</p>
                  </div>
                  <form action={unlinkResourceAction}>
                    <input type="hidden" name="linkId" value={l.id} />
                    <button type="submit" className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground">
                      Unlink<span className="sr-only"> {label.text}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-muted-foreground">Not linked yet.</p>
        )}
        {groups.some((g) => g.options.length > 0) ? (
          <LinkTargetForm resourceId={r.id} groups={groups} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {r.links.length ? "It's linked everywhere it can be." : <>Create a <Link href="/learn/new" className="font-medium text-primary hover:underline">Learning Space</Link> or a course to link it to.</>}
          </p>
        )}
      </Card>

      <Card title="Journal entries" description="Learning you recorded that used this entry.">
        {entries.length > 0 ? (
          <CompactActivityList items={entries} timeZone={profile.timezone} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Not used in your journal yet. Add it to an entry under &quot;Library entries&quot; when you <Link href="/journal/new" className="font-medium text-primary hover:underline">record learning</Link>.
          </p>
        )}
      </Card>
    </div>
  );
}
