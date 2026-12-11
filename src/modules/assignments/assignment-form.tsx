"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { saveAssignmentAction, type AssignmentFormState } from "./actions";
import { ASSIGNMENT_STATUS_LABELS, ASSIGNMENT_STATUSES } from "./schema";

export type AssignmentValues = {
  courseId: string;
  title: string;
  description: string;
  dueAt: string;
  status: string;
  weight: string;
};

const STATUS_OPTIONS = ASSIGNMENT_STATUSES.map((s) => [s, ASSIGNMENT_STATUS_LABELS[s]] as const);

type AssignmentFormProps = {
  id?: string;
  initial: AssignmentValues;
  timeZone: string;
  /** Shown on the edit page so an assignment can be moved to another course. */
  courses?: { id: string; title: string }[];
  cancelHref?: string;
};

export function AssignmentForm({ id, initial, timeZone, courses, cancelHref }: AssignmentFormProps) {
  const [state, action, pending] = useActionState<AssignmentFormState, FormData>(saveAssignmentAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {!courses && <input type="hidden" name="courseId" value={values.courseId} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Assignment added.</FormAlert>}
      <TextField label="Assignment title" name="title" id="assignment-title" defaultValue={values.title} maxLength={200} required errors={errors?.title} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Due" name="dueAt" id="assignment-dueAt" type="datetime-local" defaultValue={values.dueAt} errors={errors?.dueAt} hint={`Optional. Your time zone: ${timeZone.replaceAll("_", " ")}.`} />
        <SelectField label="Status" name="status" id="assignment-status" defaultValue={values.status} options={STATUS_OPTIONS} errors={errors?.status} />
        <TextField label="Weight (%)" name="weight" id="assignment-weight" inputMode="decimal" defaultValue={values.weight} errors={errors?.weight} hint="Optional share of the final grade." />
      </div>
      {courses && (
        <SelectField label="Course" name="courseId" id="assignment-courseId" defaultValue={values.courseId} options={courses.map((c) => [c.id, c.title] as const)} errors={errors?.courseId} />
      )}
      <TextAreaField label="Details" name="description" id="assignment-description" defaultValue={values.description} maxLength={2000} errors={errors?.description} hint="Optional instructions or notes." />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save assignment" : "Add assignment"}
        </button>
        {cancelHref && (
          <Link href={cancelHref} className={buttonStyles.secondary}>
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
