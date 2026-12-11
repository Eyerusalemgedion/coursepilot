"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { saveTaskAction, type TaskFormState } from "./actions";
import { TASK_KIND_LABELS, TASK_KINDS } from "./schema";

export type TaskValues = { title: string; notes: string; kind: string; dueAt: string; durationMinutes: string; courseId: string };
export const EMPTY_TASK: TaskValues = { title: "", notes: "", kind: "TASK", dueAt: "", durationMinutes: "", courseId: "" };

const KIND_OPTIONS = TASK_KINDS.map((k) => [k, TASK_KIND_LABELS[k]] as const);

type TaskFormProps = {
  id?: string;
  initial?: TaskValues;
  timeZone: string;
  courses: { id: string; title: string }[];
};

export function TaskForm({ id, initial = EMPTY_TASK, timeZone, courses }: TaskFormProps) {
  const [state, action, pending] = useActionState<TaskFormState, FormData>(saveTaskAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };
  const courseOptions = [["", "No course"] as const, ...courses.map((c) => [c.id, c.title] as const)];

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Added.</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="What" name="title" id="task-title" defaultValue={values.title} maxLength={200} required errors={errors?.title} hint='For example "Revise chapter 4" or "Study group".' />
        <SelectField label="Type" name="kind" id="task-kind" defaultValue={values.kind} options={KIND_OPTIONS} errors={errors?.kind} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="When" name="dueAt" id="task-dueAt" type="datetime-local" defaultValue={values.dueAt} errors={errors?.dueAt} hint={`Due time for a to-do, start time otherwise. ${timeZone.replaceAll("_", " ")}.`} />
        <TextField label="Length (minutes)" name="durationMinutes" id="task-duration" inputMode="numeric" defaultValue={values.durationMinutes} errors={errors?.durationMinutes} hint="Optional. Sessions and events only." />
        <SelectField label="Course" name="courseId" id="task-course" defaultValue={values.courseId} options={courseOptions} errors={errors?.courseId} />
      </div>
      <TextAreaField label="Notes" name="notes" id="task-notes" defaultValue={values.notes} maxLength={2000} errors={errors?.notes} hint="Optional." />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save changes" : "Add"}
        </button>
        {id && (
          <Link href="/tasks" className={buttonStyles.secondary}>
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
