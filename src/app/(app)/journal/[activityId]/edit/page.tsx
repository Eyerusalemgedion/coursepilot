import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { dateAndTimeIn } from "@/lib/journal";
import { ActivityForm } from "@/modules/journal/forms";
import { journalOptions } from "@/modules/journal/options";
import { getActivity } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit entry" };

export default async function EditActivityPage({ params }: PageProps<"/journal/[activityId]/edit">) {
  const user = await requireUser();
  const [a, profile] = await Promise.all([getActivity(user.id, (await params).activityId), getProfile(user.id)]);
  if (!a) notFound();
  const options = await journalOptions(user.id, { learningSpaceId: a.learningSpaceId });
  const { date, time } = dateAndTimeIn(a.occurredAt, profile.timezone);
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));
  const text = (v: string | null) => v ?? "";

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Journal", href: "/journal" }, { label: a.title, href: `/journal/${a.id}` }, { label: "Edit" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Edit entry</h1>
      </div>
      <Card title="Entry">
        <ActivityForm
          id={a.id}
          initial={{
            type: a.type,
            title: a.title,
            description: text(a.description),
            date,
            time: a.hasTime ? time : "",
            durationMinutes: a.durationMinutes ? String(a.durationMinutes) : "",
            courseId: text(a.courseId),
            learningSpaceId: text(a.learningSpaceId),
            learned: text(a.learned),
            practiced: text(a.practiced),
            confusedBy: text(a.confusedBy),
            nextSteps: text(a.nextSteps),
            topicIds: a.topics.map((t) => t.topic.id),
            resourceIds: a.resources.map((r) => r.resource.id),
          }}
          options={options}
          today={date > today ? date : today}
          cancelHref={`/journal/${a.id}`}
        />
      </Card>
    </div>
  );
}
