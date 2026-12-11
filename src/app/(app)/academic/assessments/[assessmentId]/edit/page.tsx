import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { toDateTimeLocalValue } from "@/lib/dates";
import { deleteResultAction } from "@/modules/assessments/actions";
import { AssessmentForm } from "@/modules/assessments/assessment-form";
import { ResultForm } from "@/modules/assessments/result-form";
import { getAssessment } from "@/modules/assessments/service";
import { listCourses } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { ReminderPanel } from "@/modules/reminders/reminder-panel";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Exam or quiz" };

export default async function EditAssessmentPage({ params }: PageProps<"/academic/assessments/[assessmentId]/edit">) {
  const user = await requireUser();
  const { assessmentId } = await params;
  const [assessment, courses, profile] = await Promise.all([
    getAssessment(user.id, assessmentId),
    listCourses(user.id),
    getProfile(user.id),
  ]);
  if (!assessment) notFound();

  const courseHref = `/academic/courses/${assessment.course.id}`;
  const result = assessment.result ?? null;
  const str = (n: number | null) => (n === null ? "" : String(n));

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <Breadcrumbs
          items={[
            { label: "Academic", href: "/academic" },
            { label: assessment.course.title, href: courseHref },
            { label: assessment.title },
          ]}
        />
        <h1 className="text-2xl font-semibold tracking-tight">{assessment.title}</h1>
      </div>

      <Card title="Result" description="Enter the mark you received. CoursePilot never fills this in for you.">
        <ResultForm
          hasResult={result !== null}
          initial={{
            assessmentId: assessment.id,
            score: str(result?.score ?? null),
            maxScore: str(result?.maxScore ?? null),
            grade: result?.grade ?? "",
            feedback: result?.feedback ?? "",
          }}
        />
        {result && (
          <div className="mt-4 border-t border-border pt-4">
            <ConfirmSubmit
              action={deleteResultAction}
              fields={{ assessmentId: assessment.id }}
              confirmMessage="Remove this result? The exam or quiz itself is kept."
              className={`${buttonStyles.secondary} hover:text-danger`}
            >
              Remove result
            </ConfirmSubmit>
          </div>
        )}
      </Card>

      <Card title="Details">
        <AssessmentForm
          id={assessment.id}
          timeZone={profile.timezone}
          courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          cancelHref={courseHref}
          initial={{
            courseId: assessment.courseId,
            title: assessment.title,
            kind: assessment.kind,
            scheduledAt: assessment.scheduledAt ? toDateTimeLocalValue(assessment.scheduledAt, profile.timezone) : "",
            location: assessment.location ?? "",
            weight: str(assessment.weight),
          }}
        />
      </Card>
      <div className="mt-8">
        <ReminderPanel userId={user.id} targetType="assessment" targetId={assessment.id} itemAt={assessment.scheduledAt} timeZone={profile.timezone} returnTo={`/academic/assessments/${assessment.id}/edit`} />
      </div>
    </div>
  );
}
