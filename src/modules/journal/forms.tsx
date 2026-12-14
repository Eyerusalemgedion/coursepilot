"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ActivityTypeTile } from "@/components/journal/activity-type";
import { ResourceTile } from "@/components/library/resource-tile";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, inputStyles, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { formatBytes } from "@/lib/file-types";
import { ACTIVITY_TYPES, MAX_DURATION_MINUTES, REFLECTION_MAX } from "@/lib/journal";
import { UNDERSTANDING_LABELS, UNDERSTANDING_LEVELS, type UnderstandingLevel } from "@/lib/learning-spaces";
import { LIBRARY_FILE_ACCEPT, LIBRARY_MAX_FILE_BYTES, type ResourceTypeName } from "@/lib/resources";
import { saveActivityAction, type JournalFormState } from "./actions";

export type ActivityValues = {
  type: string;
  title: string;
  description: string;
  date: string;
  time: string;
  durationMinutes: string;
  courseId: string;
  learningSpaceId: string;
  learned: string;
  practiced: string;
  confusedBy: string;
  nextSteps: string;
  topicIds: string[];
  resourceIds: string[];
};

export type JournalOptions = {
  courses: { id: string; label: string }[];
  spaces: { id: string; label: string }[];
  topicGroups: { label: string; topics: { id: string; label: string; understanding: UnderstandingLevel }[] }[];
  resources: { id: string; title: string; type: ResourceTypeName }[];
};

const choice =
  "relative flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

const split = (v: string | undefined) => (v ? v.split(",").filter(Boolean) : []);

/**
 * Add or edit a journal entry (H1). The server checks everything again
 * (activityFormSchema + ownership in the service); showing the understanding
 * picker only for ticked topics is a convenience.
 */
export function ActivityForm({ id, initial, options, today, cancelHref, continuesId }: { id?: string; initial: ActivityValues; options: JournalOptions; today: string; cancelHref: string; continuesId?: string }) {
  const [state, action, pending] = useActionState<JournalFormState, FormData>(saveActivityAction, undefined);
  const echoed = state && !state.ok ? state.values : undefined;
  const v: ActivityValues = echoed
    ? { ...initial, ...echoed, topicIds: split(echoed.topicIds), resourceIds: split(echoed.resourceIds) }
    : initial;
  const levels = echoed?.understanding ? (JSON.parse(echoed.understanding) as Record<string, string>) : {};
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  return <Fields key={formKey(state)} {...{ id, v, levels, action, pending, state, errors, options, today, cancelHref, continuesId }} />;
}

function Fields({
  id,
  v,
  levels,
  action,
  pending,
  state,
  errors,
  options,
  today,
  cancelHref,
  continuesId,
}: {
  id?: string;
  continuesId?: string;
  v: ActivityValues;
  levels: Record<string, string>;
  action: (fd: FormData) => void;
  pending: boolean;
  state: JournalFormState;
  errors?: Record<string, string[] | undefined>;
  options: JournalOptions;
  today: string;
  cancelHref: string;
}) {
  const [topics, setTopics] = useState(() => new Set(v.topicIds));
  const [fileError, setFileError] = useState<string | null>(null);
  const resourceIds = new Set(v.resourceIds);
  const hasTopics = options.topicGroups.some((g) => g.topics.length > 0);
  const understandingError = Object.entries(errors ?? {}).find(([k]) => k === "understanding")?.[1];

  return (
    <form action={action} className="space-y-6" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {continuesId && !id && <input type="hidden" name="continuesId" value={continuesId} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">What did you do?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {ACTIVITY_TYPES.map(([value, label, hint]) => (
            <label key={value} className={choice}>
              <input type="radio" name="type" value={value} defaultChecked={v.type === value} className="sr-only" />
              <ActivityTypeTile type={value} size="sm" />
              <span className="min-w-0">
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldMessage id="activity-type" errors={errors?.type} />
      </fieldset>

      <TextField label="Title" name="title" id="activity-title" defaultValue={v.title} maxLength={200} required errors={errors?.title} hint="For example “Recursion exercises from chapter 4”." />

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date" name="date" id="activity-date" type="date" defaultValue={v.date} max={today} required errors={errors?.date} />
        <TextField label="Time" name="time" id="activity-time" type="time" defaultValue={v.time} errors={errors?.time} hint="Optional." />
        <TextField
          label="Duration (minutes)"
          name="durationMinutes"
          id="activity-duration"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_DURATION_MINUTES}
          defaultValue={v.durationMinutes}
          errors={errors?.durationMinutes}
          hint="Optional."
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Course"
          name="courseId"
          id="activity-course"
          defaultValue={v.courseId}
          options={[["", "None"], ...options.courses.map((c) => [c.id, c.label] as const)]}
          errors={errors?.courseId}
          hint="Optional."
        />
        <SelectField
          label="Learning Space"
          name="learningSpaceId"
          id="activity-space"
          defaultValue={v.learningSpaceId}
          options={[["", "None"], ...options.spaces.map((s) => [s.id, s.label] as const)]}
          errors={errors?.learningSpaceId}
          hint="Optional."
        />
      </div>

      <TextAreaField label="Description" name="description" id="activity-description" defaultValue={v.description} rows={3} maxLength={5000} errors={errors?.description} hint="Optional. What the session was about." />

      <fieldset className="space-y-4 rounded-xl border border-border p-4">
        <legend className="px-1 text-sm font-medium">Reflection</legend>
        <p className="text-xs text-muted-foreground">All optional. A sentence or two is enough, and it&apos;s what makes this useful when you look back.</p>
        <TextAreaField label="What I learned" name="learned" id="activity-learned" defaultValue={v.learned} rows={2} maxLength={REFLECTION_MAX} errors={errors?.learned} />
        <TextAreaField label="What I practiced" name="practiced" id="activity-practiced" defaultValue={v.practiced} rows={2} maxLength={REFLECTION_MAX} errors={errors?.practiced} />
        <TextAreaField label="What confused me" name="confusedBy" id="activity-confused" defaultValue={v.confusedBy} rows={2} maxLength={REFLECTION_MAX} errors={errors?.confusedBy} />
        <TextAreaField label="What's next" name="nextSteps" id="activity-next" defaultValue={v.nextSteps} rows={2} maxLength={REFLECTION_MAX} errors={errors?.nextSteps} />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Topics</legend>
        {hasTopics ? (
          <>
            <p className="text-xs text-muted-foreground">
              Optional. For each topic you tick, you can also say how well you understand it now. Nothing changes unless you pick a new level, and every change is kept in the topic&apos;s history.
            </p>
            <FieldMessage id="activity-topics" errors={errors?.topicIds ?? understandingError} />
            <div className="max-h-96 space-y-4 overflow-y-auto rounded-lg border border-border p-3">
              {options.topicGroups
                .filter((g) => g.topics.length > 0)
                .map((g) => (
                  <div key={g.label} className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{g.label}</p>
                    <ul className="space-y-2">
                      {g.topics.map((t) => {
                        const on = topics.has(t.id);
                        return (
                          <li key={t.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                name="topicId"
                                value={t.id}
                                checked={on}
                                onChange={(e) => {
                                  const next = new Set(topics);
                                  if (e.target.checked) next.add(t.id);
                                  else next.delete(t.id);
                                  setTopics(next);
                                }}
                                className="size-4 accent-[var(--primary)]"
                              />
                              {t.label}
                            </label>
                            {on && (
                              <div className="flex items-center gap-2 sm:shrink-0">
                                <label htmlFor={`understanding-${t.id}`} className="text-xs text-muted-foreground">
                                  Understanding now<span className="sr-only"> for {t.label}</span>
                                </label>
                                <select id={`understanding-${t.id}`} name={`understanding:${t.id}`} defaultValue={levels[t.id] ?? ""} className={`${inputStyles} w-auto py-1`}>
                                  <option value="">No change ({UNDERSTANDING_LABELS[t.understanding]})</option>
                                  {UNDERSTANDING_LEVELS.filter(([lv]) => lv !== t.understanding).map(([lv, label]) => (
                                    <option key={lv} value={lv}>
                                      {label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            No topics yet. Add topics to a <Link href="/learn" className="font-medium text-primary hover:underline">Learning Space</Link> or a course to link them here.
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Library entries and evidence</legend>
        <p className="text-xs text-muted-foreground">Optional. What you used, or what shows your work. Files you upload here are saved to your Library first, then linked to this entry.</p>
        <FieldMessage id="activity-resources" errors={errors?.resourceIds} />
        {options.resources.length > 0 && (
          <ul className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-border p-3">
            {options.resources.map((r) => (
              <li key={r.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="resourceId" value={r.id} defaultChecked={resourceIds.has(r.id)} className="size-4 shrink-0 accent-[var(--primary)]" />
                  <ResourceTile type={r.type} size="sm" />
                  <span className="min-w-0 truncate">{r.title}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-1.5">
          <label htmlFor="activity-evidence" className="block text-sm font-medium">
            Upload a file
          </label>
          <input
            id="activity-evidence"
            name="evidence"
            type="file"
            accept={LIBRARY_FILE_ACCEPT}
            aria-invalid={fileError || errors?.evidence ? true : undefined}
            aria-describedby={fileError || errors?.evidence ? "activity-evidence-error" : "activity-evidence-hint"}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              setFileError(f && f.size > LIBRARY_MAX_FILE_BYTES ? `That file is ${formatBytes(f.size)}. The limit is 20 MB.` : null);
            }}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-surface-muted"
          />
          <FieldMessage id="activity-evidence" errors={fileError ? [fileError] : errors?.evidence} hint="Optional. PDF, Word (.docx), PNG, JPEG, WebP, text or Markdown, up to 20 MB. Only you can open it." />
        </div>
      </fieldset>

      <div className="flex gap-2">
        <button type="submit" disabled={pending || !!fileError} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save changes" : "Save entry"}
        </button>
        <Link href={cancelHref} className={buttonStyles.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
