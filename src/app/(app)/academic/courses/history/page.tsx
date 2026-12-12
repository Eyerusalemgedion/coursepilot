import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EmptyState } from "@/components/ui/empty-state";
import { describeChange } from "@/lib/course-history";
import { formatDateOnly } from "@/lib/dates";
import { COURSE_STATUS_LABELS } from "@/modules/courses/schema";
import { listCourseHistory } from "@/modules/courses/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Course history" };

export default async function CourseHistoryPage() {
  const user = await requireUser();
  const groups = await listCourseHistory(user.id);

  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Course history" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Course history</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every course you&apos;ve added, by term, with when it was added, dropped or changed.</p>
      </div>

      {groups.length === 0 ? (
        <EmptyState illustration="courses" message="No courses yet. Courses you add will be listed here with their history." actionLabel="Add a course" actionHref="/academic/courses/new" />
      ) : (
        groups.map((g) => (
          <section key={g.termId ?? "none"} aria-labelledby={`term-${g.termId ?? "none"}`} className="space-y-3">
            <h2 id={`term-${g.termId ?? "none"}`} className="text-lg font-semibold">{g.termName}</h2>
            <ul className="space-y-3">
              {g.courses.map((c) => (
                <li key={c.id} className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/academic/courses/${c.id}`} className="font-medium underline-offset-4 hover:underline">
                      {c.title}
                    </Link>
                    {c.code && <span className="text-sm text-muted-foreground">{c.code}</span>}
                    <Badge>{COURSE_STATUS_LABELS[c.status]}</Badge>
                  </div>
                  {c.changes.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">No changes recorded.</p>
                  ) : (
                    <ol className="mt-2 space-y-1 text-sm">
                      {c.changes.map((ch) => (
                        <li key={ch.id} className="flex flex-col sm:flex-row sm:gap-4">
                          <span className="shrink-0 tabular-nums text-muted-foreground sm:w-28">{formatDateOnly(ch.effectiveOn)}</span>
                          <span>
                            {describeChange(ch)}
                            {ch.note && <span className="text-muted-foreground">: {ch.note}</span>}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
