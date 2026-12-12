import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Trash2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { describeWhen, formatDateOnly, formatDateTime } from "@/lib/dates";
import { getProfile } from "@/modules/profile/service";
import { deleteReminderAction, dismissReminderAction, snoozeReminderAction } from "@/modules/reminders/actions";
import { listDueReminders, listUpcomingReminders, type ReminderView } from "@/modules/reminders/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Reminders" };

function Hidden({ id }: { id: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value="/reminders" />
    </>
  );
}

function ReminderRow({ r, tz, now, due }: { r: ReminderView; tz: string; now: Date; due: boolean }) {
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <Link href={r.href} className="hover:underline">{r.title}</Link>
          <Badge>{r.kind}</Badge>
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {[
            r.course,
            r.itemAt
              ? r.kind === "Fee"
                ? `Due ${formatDateOnly(r.itemAt)}` // a fee is due on a date, not at a time
                : `${describeWhen(r.itemAt, now, tz)} · ${formatDateTime(r.itemAt, tz)}`
              : "No date",
            due ? null : `Reminds you ${formatDateTime(r.remindAt, tz)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1">
        {due ? (
          <>
            <form action={dismissReminderAction}>
              <Hidden id={r.id} />
              <button type="submit" className={buttonStyles.secondary} aria-label={`Dismiss: ${r.title}`}>Dismiss</button>
            </form>
            <form action={snoozeReminderAction}>
              <Hidden id={r.id} />
              <input type="hidden" name="snooze" value="1h" />
              <button type="submit" className={buttonStyles.ghost} aria-label={`Snooze 1 hour: ${r.title}`}>Snooze 1 hour</button>
            </form>
            <form action={snoozeReminderAction}>
              <Hidden id={r.id} />
              <input type="hidden" name="snooze" value="1d" />
              <button type="submit" className={buttonStyles.ghost} aria-label={`Snooze 1 day: ${r.title}`}>Snooze 1 day</button>
            </form>
          </>
        ) : (
          <form action={deleteReminderAction}>
            <Hidden id={r.id} />
            <button type="submit" className={`${buttonStyles.ghost} px-2 hover:text-danger`} aria-label={`Remove reminder: ${r.title}`}>
              <Trash2 className="size-4" />
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

export default async function RemindersPage() {
  const user = await requireUser();
  const now = new Date();
  const [profile, due, upcoming] = await Promise.all([getProfile(user.id), listDueReminders(user.id, now), listUpcomingReminders(user.id, now)]);
  const tz = profile.timezone;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Bell className="size-6 text-primary" />
          Reminders
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Set a reminder on any assignment, exam or task from its page. Reminders appear here and at the top of CoursePilot when
          their time comes. Email and phone notifications are not available yet, so they only show while you use the app.
        </p>
      </header>

      <section aria-labelledby="due-heading" className="space-y-3">
        <h2 id="due-heading" className="text-lg font-semibold">Now</h2>
        {due.length === 0 ? (
          <EmptyState message="No reminders right now." />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {due.map((r) => <ReminderRow key={r.id} r={r} tz={tz} now={now} due />)}
          </ul>
        )}
      </section>

      <section aria-labelledby="upcoming-heading" className="space-y-3">
        <h2 id="upcoming-heading" className="text-lg font-semibold">Coming up</h2>
        {upcoming.length === 0 ? (
          <EmptyState illustration="reminders" message="No reminders set. Open an assignment, exam or task and use Set reminder." />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {upcoming.map((r) => <ReminderRow key={r.id} r={r} tz={tz} now={now} due={false} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
