import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { SpaceTile } from "@/components/learning/space-icon";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { formatDateOnly } from "@/lib/dates";
import { deleteResourceAction, unlinkResourceAction } from "@/modules/library/actions";
import { LinkTargetForm } from "@/modules/library/forms";
import { getResource, listLinkTargets } from "@/modules/library/service";
import { allTargetGroups } from "@/modules/library/targets";
import { requireUser } from "@/server/session";

export async function generateMetadata({ params }: PageProps<"/library/[resourceId]">): Promise<Metadata> {
  const user = await requireUser();
  const r = await getResource(user.id, (await params).resourceId);
  return { title: r ? r.title : "Not found" };
}

export default async function ResourcePage({ params }: PageProps<"/library/[resourceId]">) {
  const user = await requireUser();
  const [r, targets] = await Promise.all([getResource(user.id, (await params).resourceId), listLinkTargets(user.id)]);
  if (!r) notFound();
  const linkedValues = new Set(r.links.map((l) => (l.learningSpaceId ? `space:${l.learningSpaceId}` : l.courseId ? `course:${l.courseId}` : `topic:${l.topicId}`)));
  const groups = allTargetGroups(targets, linkedValues);

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: r.title }]} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ResourceTile type={r.type} size="lg" />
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
            <Link href={`/library/${r.id}/edit`} className={buttonStyles.secondary}>
              <Pencil className="size-4" />
              Edit
            </Link>
            <ConfirmSubmit action={deleteResourceAction} fields={{ id: r.id }} confirmMessage={`Delete "${r.title}" from your Library? Its links are removed too; your spaces, courses and topics stay.`} className={`${buttonStyles.ghost} hover:text-danger`}>
              <Trash2 className="size-4" />
              Delete
            </ConfirmSubmit>
          </div>
        </div>
      </div>

      {r.url && <p className="text-sm break-all text-muted-foreground">{r.url}</p>}

      {r.description && (
        <Card title={r.type === "NOTE" ? "Note" : "Description"}>
          <p className="whitespace-pre-line text-sm">{r.description}</p>
        </Card>
      )}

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
    </div>
  );
}
