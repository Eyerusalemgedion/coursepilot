import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { RESOURCE_TYPES } from "@/lib/resources";
import { ResourceForm } from "@/modules/library/forms";
import { listLinkTargets } from "@/modules/library/service";
import { spaceAndCourseGroups } from "@/modules/library/targets";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add to Library" };

// Opened from the Library, or from a space or course page with ?space= / ?course=
// to pre-tick that link. Pre-ticked values come only from the user's own targets.
export default async function NewResourcePage({ searchParams }: PageProps<"/library/new">) {
  const user = await requireUser();
  const sp = await searchParams;
  const targets = await listLinkTargets(user.id);
  const groups = spaceAndCourseGroups(targets);
  const valid = new Set(groups.flatMap((g) => g.options.map((o) => o.value)));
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
