import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { todayDateOnly, toDateOnlyValue } from "@/lib/dates";
import { ActivityForm } from "@/modules/journal/forms";
import { journalOptions } from "@/modules/journal/options";
import { topicContext } from "@/modules/journal/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Record learning" };

// Opened from the Journal, the dashboard, or a course, space or topic with
// ?course= / ?space= / ?topic= to fill that in. Only the student's own IDs are
// used; anything else is ignored.
export default async function NewActivityPage({ searchParams }: PageProps<"/journal/new">) {
  const user = await requireUser();
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [options, profile] = await Promise.all([journalOptions(user.id), getProfile(user.id)]);

  let courseId = options.courses.some((c) => c.id === param("course")) ? param("course") : "";
  let learningSpaceId = options.spaces.some((s) => s.id === param("space")) ? param("space") : "";
  const topicIds: string[] = [];
  if (param("topic")) {
    const topic = await topicContext(user.id, param("topic"));
    if (topic) {
      topicIds.push(topic.id);
      courseId ||= topic.courseId ?? "";
      if (topic.learningSpaceId && options.spaces.some((s) => s.id === topic.learningSpaceId)) learningSpaceId ||= topic.learningSpaceId;
    }
  }
  const today = toDateOnlyValue(todayDateOnly(new Date(), profile.timezone));
  const back = learningSpaceId && param("space") ? `/learn/${learningSpaceId}` : courseId && param("course") ? `/academic/courses/${courseId}` : "/journal";

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Journal", href: "/journal" }, { label: "Record learning" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Record learning</h1>
        <p className="mt-1 text-sm text-muted-foreground">What you did, what it was about, and what you made of it. Only you can see your journal.</p>
      </div>
      <Card title="Entry">
        <ActivityForm
          initial={{ type: "STUDIED", title: "", description: "", date: today, time: "", durationMinutes: "", courseId, learningSpaceId, learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds, resourceIds: [] }}
          options={options}
          today={today}
          cancelHref={back}
        />
      </Card>
    </div>
  );
}
