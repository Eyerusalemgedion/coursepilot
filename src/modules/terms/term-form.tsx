"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextField } from "@/components/ui/form";
import { saveTermAction, type TermFormState } from "./actions";
import { TERM_TYPE_LABELS, TERM_TYPES } from "./schema";

type TermValues = { name: string; type: string; startDate: string; endDate: string; academicYearId: string };
const EMPTY: TermValues = { name: "", type: "SEMESTER", startDate: "", endDate: "", academicYearId: "" };
const TYPE_OPTIONS = TERM_TYPES.map((t) => [t, TERM_TYPE_LABELS[t]] as const);

type TermFormProps = {
  id?: string;
  initial?: TermValues;
  years?: { id: string; label: string }[];
  /** Set on /setup: where to go after saving. */
  returnTo?: string;
};

export function TermForm({ id, initial = EMPTY, years = [], returnTo }: TermFormProps) {
  const [state, action, pending] = useActionState<TermFormState, FormData>(saveTermAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Term added.</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Term name" name="name" defaultValue={values.name} maxLength={100} required errors={errors?.name} hint='For example "Fall 2026" or "Semester 1".' />
        <SelectField label="Type" name="type" defaultValue={values.type} options={TYPE_OPTIONS} errors={errors?.type} />
        <TextField label="Start date" name="startDate" type="date" defaultValue={values.startDate} required errors={errors?.startDate} />
        <TextField label="End date" name="endDate" type="date" defaultValue={values.endDate} required errors={errors?.endDate} />
        {years.length > 0 && (
          <SelectField
            label="Academic year"
            name="academicYearId"
            defaultValue={values.academicYearId}
            options={[["", "None"] as const, ...years.map((y) => [y.id, y.label] as const)]}
            errors={errors?.academicYearId}
            hint="Optional."
          />
        )}
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : returnTo ? "Save and continue" : id ? "Save term" : "Add term"}
        </button>
        {id && (
          <Link href="/academic" className={buttonStyles.secondary}>
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
