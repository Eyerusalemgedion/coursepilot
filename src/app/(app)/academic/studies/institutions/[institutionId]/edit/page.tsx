import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { InstitutionForm } from "@/modules/studies/forms";
import { getInstitution } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit institution" };

export default async function EditInstitutionPage({ params }: PageProps<"/academic/studies/institutions/[institutionId]/edit">) {
  const user = await requireUser();
  const inst = await getInstitution(user.id, (await params).institutionId);
  if (!inst) notFound();
  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies", href: "/academic/studies" }, { label: `Edit ${inst.name}` }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit institution</h1>
      <InstitutionForm
        id={inst.id}
        initial={{ name: inst.name, shortName: inst.shortName ?? "", country: inst.country ?? "", website: inst.website ?? "" }}
      />
    </div>
  );
}
