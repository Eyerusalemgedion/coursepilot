import { Bell, Trash2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { deleteReminderAction } from "./actions";
import { ReminderForm } from "./reminder-form";
import type { ReminderTarget } from "./schema";
import { listRemindersFor } from "./service";

type Props = { userId: string; targetType: ReminderTarget; targetId: string; itemAt: Date | null; timeZone: string; returnTo: string };

// Reminders for one item, shown on that item's page.
export async function ReminderPanel({ userId, targetType, targetId, itemAt, timeZone, returnTo }: Props) {
  const reminders = await listRemindersFor(userId, targetType, targetId);
  return (
    <Card title="Reminders" description="Shown inside CoursePilot when the time comes. Email and phone notifications are not available yet.">
      {reminders.length > 0 && (
        <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
          {reminders.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                <Bell className="size-4 text-primary" />
                <time dateTime={r.remindAt.toISOString()}>{formatDateTime(r.remindAt, timeZone)}</time>
              </span>
              <form action={deleteReminderAction}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button type="submit" className={`${buttonStyles.ghost} px-2 hover:text-danger`} aria-label={`Remove reminder at ${formatDateTime(r.remindAt, timeZone)}`}>
                  <Trash2 className="size-4" />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <ReminderForm targetType={targetType} targetId={targetId} hasDate={itemAt !== null} timeZone={timeZone} />
    </Card>
  );
}
