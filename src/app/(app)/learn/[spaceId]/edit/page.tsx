import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { SpaceForm } from "@/modules/learning/forms";
import { getSpace } from "@/modules/learning/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit Learning Space" };

export default async function EditSpacePage({ params }: PageProps<"/learn/[spaceId]/edit">) {
  const user = await requireUser();
  const space = await getSpace(user.id, (await params).spaceId);
  if (!space) notFound();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Learning Spaces", href: "/learn" }, { label: space.title, href: `/learn/${space.id}` }, { label: "Edit" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Edit Learning Space</h1>
      </div>
      <Card title="Space">
        <SpaceForm id={space.id} initial={{ title: space.title, description: space.description ?? "", icon: space.icon, color: space.color }} />
      </Card>
    </div>
  );
}
