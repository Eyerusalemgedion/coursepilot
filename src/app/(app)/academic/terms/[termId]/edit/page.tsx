import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { toDateOnlyValue } from "@/lib/dates";
import { TermForm } from "@/modules/terms/term-form";
import { listAcademicYears } from "@/modules/studies/service";
import { getTerm } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit term" };

export default async function EditTermPage({ params }: PageProps<"/academic/terms/[termId]/edit">) {
  const user = await requireUser();
  const [term, years] = await Promise.all([getTerm(user.id, (await params).termId), listAcademicYears(user.id)]);
  if (!term) notFound();

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: `Edit ${term.name}` }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit term</h1>
      <TermForm
        id={term.id}
        years={years.map((y) => ({ id: y.id, label: `${y.label} · ${y.program.name}` }))}
        initial={{
          academicYearId: term.academicYearId ?? "",
          name: term.name,
          type: term.type,
          startDate: toDateOnlyValue(term.startDate),
          endDate: toDateOnlyValue(term.endDate),
        }}
      />
    </div>
  );
}
