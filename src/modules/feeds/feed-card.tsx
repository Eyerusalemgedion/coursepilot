"use client";

import { useActionState } from "react";
import { CalendarDays } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { addFeedAction, removeFeedAction, syncFeedAction, type AddFeedState, type SyncFeedState } from "./actions";

export type FeedView = {
  id: string;
  label: string;
  isMoodle: boolean;
  lastSync: string | null;
  lastError: string | null;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Settings > Connected sources > Moodle calendar. The link is never shown
// back (it contains the student's personal Moodle key), only the site name.
export function FeedCard({ feeds }: { feeds: FeedView[] }) {
  const [state, action, pending] = useActionState<AddFeedState, FormData>(addFeedAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = state && !state.ok ? (state.values ?? {}) : {};

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="flex items-start gap-3">
        <CalendarDays className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Moodle calendar</h3>
          <p className="text-sm text-muted-foreground">
            Your assignment and quiz deadlines from Moodle. CoursePilot reads the calendar link you give it, nothing else in your Moodle account.
          </p>
        </div>
      </div>

      {feeds.length > 0 && (
        <ul className="space-y-3">
          {feeds.map((feed) => (
            <FeedRow key={feed.id} feed={feed} />
          ))}
        </ul>
      )}

      {state?.ok && (
        <FormAlert tone="success">
          Added the calendar from {state.data.label}. {plural(state.data.upcoming, "upcoming event")}, {state.data.added} new in your inbox.
        </FormAlert>
      )}

      <details className="group rounded-lg bg-surface-muted p-3 text-sm" open={feeds.length === 0}>
        <summary className="cursor-pointer font-medium">{feeds.length ? "Add another calendar link" : "How to add your Moodle calendar"}</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>In Moodle, open <span className="text-foreground">Calendar</span> and choose <span className="text-foreground">Export calendar</span> (or Import or export calendars).</li>
          <li>Pick <span className="text-foreground">All courses</span> and <span className="text-foreground">Recent and next 60 days</span>, then press <span className="text-foreground">Get calendar URL</span>.</li>
          <li>Copy the link and paste it here.</li>
        </ol>
        <form key={formKey(state)} action={action} className="mt-3 space-y-3" noValidate>
          {state && !state.ok && !errors?.url && <FormAlert tone="error">{state.error}</FormAlert>}
          <TextField
            label="Calendar link"
            name="url"
            id="feed-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://moodle.your-university.edu/calendar/export_execute.php?..."
            defaultValue={values.url ?? ""}
            errors={errors?.url}
            hint="Keep this link private: anyone who has it can see your Moodle calendar."
          />
          <button type="submit" disabled={pending} className={buttonStyles.primary}>
            {pending ? "Checking the link…" : "Add calendar"}
          </button>
        </form>
      </details>
    </div>
  );
}

function FeedRow({ feed }: { feed: FeedView }) {
  const [state, action, pending] = useActionState<SyncFeedState, FormData>(syncFeedAction, undefined);
  return (
    <li className="space-y-2 rounded-lg border border-border p-3 text-sm">
      <p>
        <span className="font-medium">{feed.isMoodle ? "Moodle" : "Calendar"}: {feed.label}</span>
        <span className="block text-muted-foreground">
          {feed.lastSync ? `Last checked ${feed.lastSync}.` : "Not checked yet."} It is checked again when you open the Inbox, at most every 6 hours.
        </span>
      </p>
      {feed.lastError && !state?.ok && <FormAlert tone="error">Last check failed: {feed.lastError}</FormAlert>}
      {state && !state.ok && state.error !== feed.lastError && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Checked. {plural(state.data.upcoming, "upcoming event")}, {state.data.added} new in your inbox.</FormAlert>}
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="id" value={feed.id} />
          <button type="submit" disabled={pending} className={buttonStyles.secondary}>
            {pending ? "Checking…" : "Check now"}
          </button>
        </form>
        <form action={removeFeedAction}>
          <input type="hidden" name="id" value={feed.id} />
          <button type="submit" className={buttonStyles.secondary} aria-label={`Remove calendar from ${feed.label}`}>
            Remove
          </button>
        </form>
      </div>
    </li>
  );
}
