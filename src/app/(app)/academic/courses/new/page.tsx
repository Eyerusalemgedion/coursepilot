import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { CourseForm } from "@/modules/courses/course-form";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add course" };

export default async function NewCoursePage() {
  const user = await requireUser();
  const terms = await listTerms(user.id);

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Add course" }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Add course</h1>
      <CourseForm terms={terms.map((t) => ({ id: t.id, name: t.name }))} cancelHref="/academic" />
    </div>
  );
}
