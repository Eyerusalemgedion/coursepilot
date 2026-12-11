"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextField } from "@/components/ui/form";
import { saveAcademicYearAction, saveInstitutionAction, saveProgramAction, type StudiesFormState } from "./actions";
import { PROGRAM_STATUS_LABELS, PROGRAM_STATUSES } from "./schema";

type Values<K extends string> = Record<K, string>;

function Buttons({ pending, label, cancel }: { pending: boolean; label: string; cancel?: boolean }) {
  return (
    <div className="flex gap-2">
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Saving…" : label}
      </button>
      {cancel && (
        <Link href="/academic/studies" className={buttonStyles.secondary}>
          Cancel
        </Link>
      )}
    </div>
  );
}

export function InstitutionForm({ id, initial, returnTo }: { id?: string; initial?: Values<"name" | "shortName" | "country" | "website">; returnTo?: string }) {
  const [state, action, pending] = useActionState<StudiesFormState, FormData>(saveInstitutionAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { name: "", shortName: "", country: "", website: "", ...initial, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="University or school name" name="name" id="institution-name" defaultValue={v.name} maxLength={150} required errors={errors?.name} />
        <TextField label="Short name" name="shortName" id="institution-shortName" defaultValue={v.shortName} maxLength={30} errors={errors?.shortName} hint="Optional, for example AAU." />
        <TextField label="Country" name="country" id="institution-country" defaultValue={v.country} maxLength={80} errors={errors?.country} hint="Optional." />
        <TextField label="Website" name="website" id="institution-website" type="url" defaultValue={v.website} errors={errors?.website} hint="Optional." />
      </div>
      <Buttons pending={pending} label={returnTo ? "Save and continue" : id ? "Save institution" : "Add institution"} cancel={Boolean(id) && !returnTo} />
    </form>
  );
}

type ProgramKeys = "institutionId" | "name" | "degreeType" | "faculty" | "department" | "yearOfStudy" | "cohort" | "status" | "startDate" | "expectedEndDate";

export function ProgramForm({
  id,
  initial,
  institutions,
  returnTo,
}: {
  id?: string;
  initial: Values<ProgramKeys>;
  institutions: { id: string; name: string }[];
  /** Set on /setup: where to go after saving. Hides Cancel (setup has "Skip for now"). */
  returnTo?: string;
}) {
  const [state, action, pending] = useActionState<StudiesFormState, FormData>(saveProgramAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { ...initial, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <SelectField label="Institution" name="institutionId" id="program-institution" defaultValue={v.institutionId} options={institutions.map((i) => [i.id, i.name] as const)} errors={errors?.institutionId} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField label="Program" name="name" id="program-name" defaultValue={v.name} maxLength={150} required errors={errors?.name} hint='For example "Computer Science".' />
        <TextField label="Degree" name="degreeType" id="program-degree" defaultValue={v.degreeType} maxLength={40} errors={errors?.degreeType} hint="Optional, for example BSc." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Faculty or school" name="faculty" id="program-faculty" defaultValue={v.faculty} maxLength={150} errors={errors?.faculty} hint="Optional." />
        <TextField label="Department" name="department" id="program-department" defaultValue={v.department} maxLength={150} errors={errors?.department} hint="Optional." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Current year of study" name="yearOfStudy" id="program-year" inputMode="numeric" defaultValue={v.yearOfStudy} errors={errors?.yearOfStudy} hint="Optional, 1 for first year." />
        <TextField label="Batch or cohort" name="cohort" id="program-cohort" defaultValue={v.cohort} maxLength={60} errors={errors?.cohort} hint='Optional, as your university writes it, for example "2023 batch" or "Section B".' />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Status" name="status" id="program-status" defaultValue={v.status} options={PROGRAM_STATUSES.map((s) => [s, PROGRAM_STATUS_LABELS[s]] as const)} errors={errors?.status} />
        <TextField label="Started" name="startDate" id="program-start" type="date" defaultValue={v.startDate} errors={errors?.startDate} hint="Optional." />
        <TextField label="Expected to finish" name="expectedEndDate" id="program-end" type="date" defaultValue={v.expectedEndDate} errors={errors?.expectedEndDate} hint="Optional." />
      </div>
      <Buttons pending={pending} label={returnTo ? "Save and continue" : id ? "Save program" : "Add program"} cancel={!returnTo} />
    </form>
  );
}

type YearKeys = "programId" | "label" | "yearOfStudy" | "startDate" | "endDate";

export function AcademicYearForm({ id, initial, programs }: { id?: string; initial: Values<YearKeys>; programs: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<StudiesFormState, FormData>(saveAcademicYearAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { ...initial, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <SelectField label="Program" name="programId" id="year-program" defaultValue={v.programId} options={programs.map((p) => [p.id, p.name] as const)} errors={errors?.programId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Label" name="label" id="year-label" defaultValue={v.label} maxLength={30} required errors={errors?.label} hint='For example "2026/27".' />
        <TextField label="Year of study" name="yearOfStudy" id="year-yearOfStudy" inputMode="numeric" defaultValue={v.yearOfStudy} errors={errors?.yearOfStudy} hint="Optional. Which year of the program this was." />
        <TextField label="Start date" name="startDate" id="year-start" type="date" defaultValue={v.startDate} required errors={errors?.startDate} />
        <TextField label="End date" name="endDate" id="year-end" type="date" defaultValue={v.endDate} required errors={errors?.endDate} />
      </div>
      <Buttons pending={pending} label={id ? "Save academic year" : "Add academic year"} cancel />
    </form>
  );
}
