import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { AcademicYearForm } from "@/modules/studies/forms";
import { listPrograms } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add academic year" };

export default async function NewAcademicYearPage({ searchParams }: PageProps<"/academic/studies/years/new">) {
  const user = await requireUser();
  const programs = await listPrograms(user.id);
  if (programs.length === 0) redirect("/academic/studies");
  const wanted = (await searchParams).programId;
  const program = programs.find((p) => p.id === wanted) ?? programs[0];

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies", href: "/academic/studies" }, { label: "Add academic year" }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Add academic year</h1>
      <AcademicYearForm
        programs={programs.map((p) => ({ id: p.id, name: p.name }))}
        initial={{ programId: program.id, label: "", yearOfStudy: program.yearOfStudy ? String(program.yearOfStudy) : "", startDate: "", endDate: "" }}
      />
    </div>
  );
}
