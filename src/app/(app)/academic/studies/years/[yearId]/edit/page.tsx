import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { toDateOnlyValue } from "@/lib/dates";
import { AcademicYearForm } from "@/modules/studies/forms";
import { getAcademicYear, listPrograms } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit academic year" };

export default async function EditAcademicYearPage({ params }: PageProps<"/academic/studies/years/[yearId]/edit">) {
  const user = await requireUser();
  const [year, programs] = await Promise.all([getAcademicYear(user.id, (await params).yearId), listPrograms(user.id)]);
  if (!year) notFound();
  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies", href: "/academic/studies" }, { label: `Edit ${year.label}` }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit academic year</h1>
      <AcademicYearForm
        id={year.id}
        programs={programs.map((p) => ({ id: p.id, name: p.name }))}
        initial={{
          programId: year.programId,
          label: year.label,
          yearOfStudy: year.yearOfStudy === null ? "" : String(year.yearOfStudy),
          startDate: toDateOnlyValue(year.startDate),
          endDate: toDateOnlyValue(year.endDate),
        }}
      />
    </div>
  );
}
