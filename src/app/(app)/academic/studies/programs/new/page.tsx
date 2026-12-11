import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ProgramForm } from "@/modules/studies/forms";
import { listInstitutions } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add program" };

export default async function NewProgramPage({ searchParams }: PageProps<"/academic/studies/programs/new">) {
  const user = await requireUser();
  const institutions = await listInstitutions(user.id);
  if (institutions.length === 0) redirect("/academic/studies");
  const wanted = (await searchParams).institutionId;
  // Pre-select only an institution this user owns; anything else falls back to the first.
  const institutionId = institutions.find((i) => i.id === wanted)?.id ?? institutions[0].id;

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies", href: "/academic/studies" }, { label: "Add program" }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Add program</h1>
      <ProgramForm
        institutions={institutions.map((i) => ({ id: i.id, name: i.name }))}
        initial={{ institutionId, name: "", degreeType: "", faculty: "", department: "", yearOfStudy: "", cohort: "", status: "ACTIVE", startDate: "", expectedEndDate: "" }}
      />
    </div>
  );
}
