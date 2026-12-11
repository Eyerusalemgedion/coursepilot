import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { toDateOnlyValue } from "@/lib/dates";
import { ProgramForm } from "@/modules/studies/forms";
import { getProgram, listInstitutions } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit program" };

export default async function EditProgramPage({ params }: PageProps<"/academic/studies/programs/[programId]/edit">) {
  const user = await requireUser();
  const [program, institutions] = await Promise.all([getProgram(user.id, (await params).programId), listInstitutions(user.id)]);
  if (!program) notFound();
  const date = (d: Date | null) => (d ? toDateOnlyValue(d) : "");
  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies", href: "/academic/studies" }, { label: `Edit ${program.name}` }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit program</h1>
      <ProgramForm
        id={program.id}
        institutions={institutions.map((i) => ({ id: i.id, name: i.name }))}
        initial={{
          institutionId: program.institutionId,
          name: program.name,
          degreeType: program.degreeType ?? "",
          faculty: program.faculty ?? "",
          department: program.department ?? "",
          yearOfStudy: program.yearOfStudy === null ? "" : String(program.yearOfStudy),
          cohort: program.cohort ?? "",
          status: program.status,
          startDate: date(program.startDate),
          expectedEndDate: date(program.expectedEndDate),
        }}
      />
    </div>
  );
}
