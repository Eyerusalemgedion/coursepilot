import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { ResourceForm } from "@/modules/library/forms";
import { getResource } from "@/modules/library/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit Library entry" };

export default async function EditResourcePage({ params }: PageProps<"/library/[resourceId]/edit">) {
  const user = await requireUser();
  const r = await getResource(user.id, (await params).resourceId);
  if (!r) notFound();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: r.title, href: `/library/${r.id}` }, { label: "Edit" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Edit Library entry</h1>
      </div>
      <Card title="Entry" description={r.file ? "You can rename it or describe it. To use a different file, upload it as a new entry." : undefined}>
        <ResourceForm id={r.id} initial={{ type: r.type, title: r.title, url: r.url ?? "", author: r.author ?? "", description: r.description ?? "" }} cancelHref={`/library/${r.id}`} />
      </Card>
    </div>
  );
}
