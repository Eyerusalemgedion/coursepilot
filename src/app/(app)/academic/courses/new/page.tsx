import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { CourseForm } from "@/modules/courses/course-form";
import { getProfile } from "@/modules/profile/service";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Add course" };

export default async function NewCoursePage() {
  const user = await requireUser();
  const [terms, profile] = await Promise.all([listTerms(user.id), getProfile(user.id)]);
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));

  return (
    <div className="max-w-2xl">
      <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Add course" }]} />
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Add course</h1>
      <CourseForm terms={terms.map((t) => ({ id: t.id, name: t.name }))} cancelHref="/academic" today={today} />
    </div>
  );
}
