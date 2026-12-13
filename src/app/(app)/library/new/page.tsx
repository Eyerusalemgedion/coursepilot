import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { RESOURCE_TYPES } from "@/lib/resources";
import { getActivity } from "@/modules/journal/service";
import { ResourceForm } from "@/modules/library/forms";
import { listLinkTargets } from "@/modules/library/service";
import { spaceAndCourseGroups } from "@/modules/library/targets";
import { requireUser } from "@/server/session";

export async function generateMetadata({ searchParams }: PageProps<"/library/new">): Promise<Metadata> {
  return { title: typeof (await searchParams).activity === "string" ? "Write a note" : "Add to Library" };
}

// Opened from the Library, or from a space or course page with ?space= / ?course=
// to pre-tick that link. Pre-ticked values come only from the user's own targets.
// From a journal entry (?activity=, H4) it writes a note that is attached to the
// entry, with the entry's space or course pre-ticked; saving returns to the entry.
export default async function NewResourcePage({ searchParams }: PageProps<"/library/new">) {
  const user = await requireUser();
  const sp = await searchParams;
  const activityParam = typeof sp.activity === "string" ? sp.activity : null;
  const [targets, activity] = await Promise.all([listLinkTargets(user.id), activityParam ? getActivity(user.id, activityParam) : null]);
  if (activityParam && !activity) notFound();
  const groups = spaceAndCourseGroups(targets);
  const valid = new Set(groups.flatMap((g) => g.options.map((o) => o.value)));

  if (activity) {
    const pre = [activity.learningSpace ? `space:${activity.learningSpace.id}` : null, activity.course ? `course:${activity.course.id}` : null].filter((v): v is string => !!v && valid.has(v));
    const entryHref = `/journal/${activity.id}`;
    return (
      <div className="max-w-2xl space-y-6">
        <div>
          <Breadcrumbs items={[{ label: "Journal", href: "/journal" }, { label: activity.title, href: entryHref }, { label: "Write a note" }]} />
          <h1 className="text-2xl font-semibold tracking-tight">Write a note</h1>
          <p className="mt-1 text-sm text-muted-foreground">It is saved in your Library and attached to &quot;{activity.title}&quot;.</p>
        </div>
        <Card title="Note" description="Only you can see it.">
          <ResourceForm initial={{ type: "NOTE", title: "", url: "", author: "", description: "" }} linkGroups={groups} preselected={pre} activityId={activity.id} cancelHref={entryHref} />
        </Card>
      </div>
    );
  }

  const pre = [typeof sp.space === "string" ? `space:${sp.space}` : null, typeof sp.course === "string" ? `course:${sp.course}` : null].filter((v): v is string => !!v && valid.has(v));
  const returnTo = pre[0]?.startsWith("space:") ? `/learn/${pre[0].slice(6)}` : pre[0]?.startsWith("course:") ? `/academic/courses/${pre[0].slice(7)}` : undefined;
  const type = typeof sp.type === "string" && (RESOURCE_TYPES as readonly string[]).includes(sp.type) ? sp.type : "LINK";
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "Add" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Add to Library</h1>
      </div>
      <Card title="Entry" description="CoursePilot saves what you type here and never opens the page itself.">
        <ResourceForm initial={{ type, title: "", url: "", author: "", description: "" }} linkGroups={groups} preselected={pre} returnTo={returnTo} cancelHref={returnTo ?? "/library"} />
      </Card>
    </div>
  );
}
