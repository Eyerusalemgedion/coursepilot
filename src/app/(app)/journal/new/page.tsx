import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { ACTIVITY_TYPE_VALUES } from "@/lib/journal";
import { ActivityForm } from "@/modules/journal/forms";
import { journalOptions } from "@/modules/journal/options";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResourceTile, resourceMeta } from "@/components/library/resource-tile";
import { continuation } from "@/modules/journal/questions";
import { topicContext } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export async function generateMetadata({ searchParams }: PageProps<"/journal/new">): Promise<Metadata> {
  return { title: typeof (await searchParams).continue === "string" ? "Continue learning" : "Record learning" };
}

// Opened from the Journal, the dashboard, or a course, space or topic with
// ?course= / ?space= / ?topic= to fill that in. Only the student's own IDs are
// used; anything else is ignored. "Continue" on an entry (H6) opens it with
// ?continue=<id>: the same course, space, topics and Library entries are
// ticked, its next steps and Library entries are shown above the form, and the
// new entry records which one it continues.
export default async function NewActivityPage({ searchParams }: PageProps<"/journal/new">) {
  const user = await requireUser();
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [options, profile] = await Promise.all([journalOptions(user.id), getProfile(user.id)]);

  const from = param("continue") ? await continuation(user.id, param("continue")) : null;
  if (param("continue") && !from) notFound();

  let courseId = from?.courseId ?? (options.courses.some((c) => c.id === param("course")) ? param("course") : "");
  let learningSpaceId = from?.learningSpaceId ?? (options.spaces.some((s) => s.id === param("space")) ? param("space") : "");
  const topicIds: string[] = from ? from.topics.map((t) => t.topicId) : [];
  const resourceIds: string[] = from ? from.resources.map((r) => r.resource.id) : [];
  if (param("topic")) {
    const topic = await topicContext(user.id, param("topic"));
    if (topic) {
      topicIds.push(topic.id);
      courseId ||= topic.courseId ?? "";
      if (topic.learningSpaceId && options.spaces.some((s) => s.id === topic.learningSpaceId)) learningSpaceId ||= topic.learningSpaceId;
    }
  }
  const type = (ACTIVITY_TYPE_VALUES as readonly string[]).includes(param("type")) ? param("type") : "STUDIED";
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));
  const back = from ? `/journal/${from.id}` : learningSpaceId && param("space") ? `/learn/${learningSpaceId}` : courseId && param("course") ? `/academic/courses/${courseId}` : "/journal";

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Breadcrumbs items={from ? [{ label: "Journal", href: "/journal" }, { label: from.title, href: `/journal/${from.id}` }, { label: "Continue" }] : [{ label: "Journal", href: "/journal" }, { label: "Record learning" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">{from ? "Continue learning" : "Record learning"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {from ? <>Picking up from &quot;{from.title}&quot;. Its course, space, topics and Library entries are ticked below.</> : "What you did, what it was about, and what you made of it. Only you can see your journal."}
        </p>
      </div>
      {from && (from.nextSteps || from.resources.length > 0) && (
        <Card title="Where you left off">
          {from.nextSteps && (
            <div className="text-sm">
              <p className="font-medium">What&apos;s next</p>
              <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{from.nextSteps}</p>
            </div>
          )}
          {from.resources.length > 0 && (
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
              {from.resources.map(({ resource: r }) => (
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
          )}
        </Card>
      )}
      <Card title="Entry">
        <ActivityForm
          initial={{ type, title: "", description: "", date: today, time: "", durationMinutes: "", courseId, learningSpaceId, learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds, resourceIds }}
          options={options}
          today={today}
          cancelHref={back}
          continuesId={from?.id}
        />
      </Card>
    </div>
  );
}
