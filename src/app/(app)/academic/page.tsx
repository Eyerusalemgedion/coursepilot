import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly } from "@/lib/dates";
import { COURSE_STATUS_LABELS } from "@/modules/courses/schema";
import { listCourses } from "@/modules/courses/service";
import { getAcademicProfile, listAcademicYears } from "@/modules/studies/service";
import { deleteTermAction } from "@/modules/terms/actions";
import { TERM_TYPE_LABELS } from "@/modules/terms/schema";
import { TermForm } from "@/modules/terms/term-form";
import { listTerms } from "@/modules/terms/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Academic" };

export default async function AcademicPage() {
  const user = await requireUser();
  const [terms, courses, profile, years] = await Promise.all([
    listTerms(user.id),
    listCourses(user.id),
    getAcademicProfile(user.id),
    listAcademicYears(user.id),
  ]);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Academic</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your terms, courses and assignments.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/academic/deadlines" className={buttonStyles.secondary}>
            <CalendarClock className="size-4" />
            Deadlines
          </Link>
          <Link href="/academic/courses/new" className={buttonStyles.primary}>
            <Plus className="size-4" />
            Add course
          </Link>
        </div>
      </header>

      <section aria-labelledby="studies-heading" className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="studies-heading" className="text-sm font-semibold">Your studies</h2>
            {profile.programs.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Add your university and program (optional). Later features use them to show what is relevant to you.
              </p>
            ) : (
              <ul className="mt-1 space-y-0.5 text-sm">
                {profile.programs.map((p) => (
                  <li key={p.id}>
                    <span className="font-medium">{[p.degreeType, p.name].filter(Boolean).join(" ")}</span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {[p.institution.shortName ?? p.institution.name, p.department, p.yearOfStudy ? `Year ${p.yearOfStudy}` : null, p.cohort].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-sm text-muted-foreground">
              {profile.currentTerms.length > 0
                ? `Current term: ${profile.currentTerms
                    .map((t) => [t.name, t.academicYear?.label].filter(Boolean).join(", "))
                    .join(" and ")}`
                : terms.length > 0
                  ? "No current term: none of your terms covers today's date."
                  : null}
            </p>
          </div>
          <Link href="/academic/studies" className={buttonStyles.secondary}>
            {profile.programs.length === 0 ? "Add your studies" : "Manage studies"}
          </Link>
        </div>
      </section>

      <section aria-labelledby="courses-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="courses-heading" className="text-lg font-semibold">Courses</h2>
          {courses.length > 0 && (
            <Link href="/academic/courses/history" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Course history
            </Link>
          )}
        </div>
        {courses.length === 0 ? (
          <EmptyState illustration="courses" message="No courses yet. Add the courses you are taking this term." actionLabel="Add your first course" actionHref="/academic/courses/new" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <li key={course.id}>
                <Link
                  href={`/academic/courses/${course.id}`}
                  className="block h-full rounded-xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{course.title}</p>
                    <Badge>{COURSE_STATUS_LABELS[course.status]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[course.code, course.term?.name ?? "No term", course.credits !== null ? `${course.credits} credits` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {course._count.assignments === 0
                      ? "No pending assignments"
                      : `${course._count.assignments} pending assignment${course._count.assignments === 1 ? "" : "s"}`}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="terms-heading" className="space-y-3">
        <h2 id="terms-heading" className="text-lg font-semibold">Terms</h2>
        {terms.length === 0 ? (
          <EmptyState message="No terms yet. Add a semester to group your courses and see its dates." />
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {terms.map((term) => (
              <li key={term.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">
                    {term.name} <span className="text-xs font-normal text-muted-foreground">({TERM_TYPE_LABELS[term.type]}{term.academicYear ? `, ${term.academicYear.label}` : ""})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateOnly(term.startDate)} to {formatDateOnly(term.endDate)} · {term._count.courses} course{term._count.courses === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Link href={`/academic/terms/${term.id}/edit`} className={`${buttonStyles.ghost} px-2`}>
                    <Pencil className="size-4" />
                    <span className="sr-only">Edit {term.name}</span>
                  </Link>
                  <ConfirmSubmit
                    action={deleteTermAction}
                    fields={{ id: term.id }}
                    confirmMessage={`Delete the term "${term.name}"? Its courses are kept, just without a term.`}
                    className={`${buttonStyles.ghost} px-2 hover:text-danger`}
                  >
                    <Trash2 className="size-4" />
                    <span className="sr-only">Delete {term.name}</span>
                  </ConfirmSubmit>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Card title="Add a term" description="A semester, trimester or quarter with its start and end dates.">
          <TermForm years={years.map((y) => ({ id: y.id, label: `${y.label} · ${y.program.name}` }))} />
        </Card>
      </section>
    </div>
  );
}
