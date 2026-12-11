"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { saveCourseAction, type CourseFormState } from "./actions";
import { COURSE_STATUS_LABELS, COURSE_STATUSES } from "./schema";

export type CourseValues = {
  title: string;
  code: string;
  description: string;
  credits: string;
  status: string;
  termId: string;
};

const EMPTY: CourseValues = { title: "", code: "", description: "", credits: "", status: "ACTIVE", termId: "" };
const STATUS_OPTIONS = COURSE_STATUSES.map((s) => [s, COURSE_STATUS_LABELS[s]] as const);

type CourseFormProps = {
  id?: string;
  initial?: CourseValues;
  terms: { id: string; name: string }[];
  cancelHref: string;
  /** Only when adding: today's date in the student's time zone, the default for "Added on". */
  today?: string;
  /**
   * Set on /setup: a shorter form (title, code, credits, term) that returns
   * there after saving, so the student can add the next course.
   */
  returnTo?: string;
};

export function CourseForm({ id, initial = EMPTY, terms, cancelHref, today, returnTo }: CourseFormProps) {
  const compact = Boolean(returnTo);
  const [state, action, pending] = useActionState<CourseFormState, FormData>(saveCourseAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values: CourseValues & { addedOn?: string } = { ...initial, addedOn: today, ...(state && !state.ok ? state.values : {}) };
  const termOptions = [["", "No term"] as const, ...terms.map((t) => [t.id, t.name] as const)];

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField label="Course title" name="title" defaultValue={values.title} maxLength={150} required errors={errors?.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Course code" name="code" defaultValue={values.code} maxLength={30} errors={errors?.code} hint="Optional, for example CS201." />
        <TextField label="Credits" name="credits" inputMode="decimal" defaultValue={values.credits} errors={errors?.credits} hint="Optional, for example 3 or 3.5." />
        <SelectField label="Term" name="termId" defaultValue={values.termId} options={termOptions} errors={errors?.termId} hint={terms.length === 0 ? "Add a term on the Academic page to group courses by semester." : undefined} />
        {compact ? (
          <>
            <input type="hidden" name="status" value="ACTIVE" />
            <input type="hidden" name="addedOn" value={values.addedOn ?? ""} />
          </>
        ) : (
          <SelectField label="Status" name="status" defaultValue={values.status} options={STATUS_OPTIONS} errors={errors?.status} />
        )}
        {!id && !compact && (
          <TextField label="Added on" name="addedOn" type="date" defaultValue={values.addedOn} errors={errors?.addedOn} hint="When you registered for it. Kept in the course history." />
        )}
      </div>
      {compact ? (
        <input type="hidden" name="description" value="" />
      ) : (
        <TextAreaField label="Description" name="description" defaultValue={values.description} maxLength={2000} errors={errors?.description} hint="Optional notes about the course." />
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save course" : "Add course"}
        </button>
        {!compact && (
          <Link href={cancelHref} className={buttonStyles.secondary}>
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
