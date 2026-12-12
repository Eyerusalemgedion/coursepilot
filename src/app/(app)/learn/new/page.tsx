import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { DEFAULT_SPACE_COLOR, DEFAULT_SPACE_ICON } from "@/lib/learning-spaces";
import { SpaceForm } from "@/modules/learning/forms";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "New Learning Space" };

export default async function NewSpacePage() {
  await requireUser();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Learning Spaces", href: "/learn" }, { label: "New space" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">New Learning Space</h1>
      </div>
      <Card title="Space" description="Pick an icon and colour so you can spot it quickly. Only you can see your spaces.">
        <SpaceForm initial={{ title: "", description: "", icon: DEFAULT_SPACE_ICON, color: DEFAULT_SPACE_COLOR }} />
      </Card>
    </div>
  );
}
