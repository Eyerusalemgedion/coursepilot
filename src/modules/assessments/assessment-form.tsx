"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextField } from "@/components/ui/form";
import { saveAssessmentAction, type AssessmentFormState } from "./actions";
import { ASSESSMENT_KIND_LABELS, ASSESSMENT_KINDS } from "./schema";

export type AssessmentValues = {
  courseId: string;
  title: string;
  kind: string;
  scheduledAt: string;
  location: string;
  weight: string;
};

const KIND_OPTIONS = ASSESSMENT_KINDS.map((k) => [k, ASSESSMENT_KIND_LABELS[k]] as const);

type AssessmentFormProps = {
  id?: string;
  initial: AssessmentValues;
  timeZone: string;
  courses?: { id: string; title: string }[];
  cancelHref?: string;
};

export function AssessmentForm({ id, initial, timeZone, courses, cancelHref }: AssessmentFormProps) {
  const [state, action, pending] = useActionState<AssessmentFormState, FormData>(saveAssessmentAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {!courses && <input type="hidden" name="courseId" value={values.courseId} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Exam or quiz added.</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="Exam or quiz title" name="title" id="assessment-title" defaultValue={values.title} maxLength={200} required errors={errors?.title} />
        <SelectField label="Type" name="kind" id="assessment-kind" defaultValue={values.kind} options={KIND_OPTIONS} errors={errors?.kind} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date and time" name="scheduledAt" id="assessment-scheduledAt" type="datetime-local" defaultValue={values.scheduledAt} errors={errors?.scheduledAt} hint={`Optional. Your time zone: ${timeZone.replaceAll("_", " ")}.`} />
        <TextField label="Location" name="location" id="assessment-location" defaultValue={values.location} maxLength={120} errors={errors?.location} hint="Optional, for example Hall B." />
        <TextField label="Weight of grade (%)" name="weight" id="assessment-weight" inputMode="decimal" defaultValue={values.weight} errors={errors?.weight} hint="Optional share of the final grade." />
      </div>
      {courses && (
        <SelectField label="Course" name="courseId" id="assessment-courseId" defaultValue={values.courseId} options={courses.map((c) => [c.id, c.title] as const)} errors={errors?.courseId} />
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save changes" : "Add exam or quiz"}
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
