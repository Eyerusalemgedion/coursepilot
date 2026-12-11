import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { CourseForm } from "@/modules/courses/course-form";
import { getCourse } from "@/modules/courses/service";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit course" };

export default async function EditCoursePage({ params }: PageProps<"/academic/courses/[courseId]/edit">) {
  const user = await requireUser();
  const { courseId } = await params;
  const [course, terms] = await Promise.all([getCourse(user.id, courseId), listTerms(user.id)]);
  if (!course) notFound();

  return (
    <div className="max-w-2xl">
      <Breadcrumbs
        items={[
          { label: "Academic", href: "/academic" },
          { label: course.title, href: `/academic/courses/${course.id}` },
          { label: "Edit" },
        ]}
      />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Edit course</h1>
      <CourseForm
        id={course.id}
        terms={terms.map((t) => ({ id: t.id, name: t.name }))}
        cancelHref={`/academic/courses/${course.id}`}
        initial={{
          title: course.title,
          code: course.code ?? "",
          description: course.description ?? "",
          credits: course.credits === null ? "" : String(course.credits),
          status: course.status,
          termId: course.termId ?? "",
        }}
      />
    </div>
  );
}
