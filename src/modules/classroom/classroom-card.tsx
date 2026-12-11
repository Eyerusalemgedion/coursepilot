"use client";

import { useActionState } from "react";
import { GraduationCap } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField } from "@/components/ui/form";
import { disconnectClassroomAction, syncClassroomAction, updateClassroomCourseAction, type CourseState, type SyncState } from "./actions";

type CourseRow = { id: string; name: string; section: string | null; included: boolean; courseId: string | null };

type Props = {
  configured: boolean;
  flash: { tone: "success" | "error"; text: string } | null;
  connection: { googleEmail: string; lastSync: string | null; lastError: string | null; courses: CourseRow[] } | null;
  ownCourses: { id: string; label: string }[];
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Settings > Connected sources > Google Classroom. Read-only access; shows the
// real state only: not set up on this server, not connected, or connected.
export function ClassroomCard({ configured, flash, connection, ownCourses }: Props) {
  const [state, sync, pending] = useActionState<SyncState, FormData>(syncClassroomAction, undefined);

  return (
    <div id="classroom" className="scroll-mt-20 space-y-3 border-t border-border pt-4">
      <div className="flex items-start gap-3">
        <GraduationCap className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Google Classroom</h3>
          <p className="text-sm text-muted-foreground">
            Announcements and coursework from your Classroom courses. CoursePilot can only read them; it can&rsquo;t post, submit or change anything.
          </p>
        </div>
      </div>

      {flash && <FormAlert tone={flash.tone}>{flash.text}</FormAlert>}

      {!configured ? (
        <p className="text-sm text-muted-foreground">Not available yet: Google Classroom isn&rsquo;t set up on this CoursePilot server.</p>
      ) : !connection ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            You&rsquo;ll sign in with Google and approve read-only access. If you use a school account, your school may need to allow outside apps first.
          </p>
          {/* A plain GET form, not <Link>: the route redirects to Google, and must never be prefetched. */}
          <form action="/api/google/connect" method="get">
            <button type="submit" className={buttonStyles.primary}>Connect Google Classroom</button>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">
            <span className="font-medium text-success">Connected</span> as {connection.googleEmail}.{" "}
            <span className="text-muted-foreground">
              {connection.lastSync ? `Last checked ${connection.lastSync}.` : "Not checked yet."} It is checked again when you open the Inbox, at most every 3 hours.
            </span>
          </p>
          {connection.lastError && !state?.ok && <FormAlert tone="error">Last check failed: {connection.lastError}</FormAlert>}
          {state && !state.ok && state.error !== connection.lastError && <FormAlert tone="error">{state.error}</FormAlert>}
          {state?.ok && (
            <FormAlert tone="success">
              Checked {plural(state.data.courses, "course")}. {state.data.added} new in your inbox.
            </FormAlert>
          )}

          {connection.courses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active Classroom courses found for this account yet.</p>
          ) : (
            <ul className="space-y-2" aria-label="Your Classroom courses">
              {connection.courses.map((c) => (
                <CourseItem key={c.id} course={c} ownCourses={ownCourses} />
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <form action={sync}>
              <button type="submit" disabled={pending} className={buttonStyles.secondary}>
                {pending ? "Checking…" : "Check now"}
              </button>
            </form>
            <form action={disconnectClassroomAction}>
              <button type="submit" className={buttonStyles.secondary}>Disconnect Google Classroom</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function CourseItem({ course, ownCourses }: { course: CourseRow; ownCourses: Props["ownCourses"] }) {
  const [state, action, pending] = useActionState<CourseState, FormData>(updateClassroomCourseAction, undefined);
  const id = (name: string) => `cc-${course.id}-${name}`;
  const title = course.section ? `${course.name} (${course.section})` : course.name;
  return (
    <li className="rounded-lg border border-border p-3 text-sm">
      <form action={action} className="space-y-2">
        <input type="hidden" name="id" value={course.id} />
        <div className="flex items-center gap-2">
          <input id={id("included")} name="included" type="checkbox" defaultChecked={course.included} className="size-4 accent-primary" />
          <label htmlFor={id("included")} className="font-medium">
            Include {title}
          </label>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <SelectField
              label="Your CoursePilot course"
              name="courseId"
              id={id("courseId")}
              defaultValue={course.courseId ?? ""}
              options={[["", "Not linked"], ...ownCourses.map((c) => [c.id, c.label] as const)]}
            />
          </div>
          <button type="submit" disabled={pending} className={buttonStyles.secondary} aria-label={`Save ${title}`}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
        {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
        {state?.ok && <FormAlert tone="success">Saved.</FormAlert>}
      </form>
    </li>
  );
}
