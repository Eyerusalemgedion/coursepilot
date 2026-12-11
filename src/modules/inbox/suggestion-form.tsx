"use client";

import Link from "next/link";
import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { acceptSuggestionAction, dismissSuggestionAction, type AcceptFormState } from "./actions";

const ADD_AS_OPTIONS = [
  ["ASSIGNMENT", "Assignment"],
  ["EXAM", "Exam or quiz"],
  ["TASK", "To-do"],
] as const;

const KIND_TO_ADD_AS = { ADD_ASSIGNMENT: "ASSIGNMENT", ADD_EXAM: "EXAM", ADD_TASK: "TASK" } as const;

type Props = {
  suggestion: {
    id: string;
    kind: keyof typeof KIND_TO_ADD_AS;
    payload: { title: string; date: string; dateEvidence: string; time: string | null; timeEvidence: string | null; courseId: string | null };
  };
  courses: { id: string; label: string }[];
  returnTo: string;
};

// One suggested action: every field can be changed before adding, and the
// time must be confirmed by the student when the announcement doesn't state it.
export function SuggestionForm({ suggestion, courses, returnTo }: Props) {
  const [state, action, pending] = useActionState<AcceptFormState, FormData>(acceptSuggestionAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const p = suggestion.payload;
  const initial = { addAs: KIND_TO_ADD_AS[suggestion.kind], title: p.title, courseId: p.courseId ?? "", date: p.date, time: p.time ?? "" };
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };
  const id = (name: string) => `sg-${suggestion.id}-${name}`;

  if (state?.ok) {
    return (
      <FormAlert tone="success">
        Added. <Link href={state.data.href} className="font-medium underline">See it</Link>
      </FormAlert>
    );
  }

  return (
    <div className="space-y-3">
      <form key={formKey(state)} action={action} className="space-y-3" noValidate>
        <input type="hidden" name="id" value={suggestion.id} />
        {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Add as" name="addAs" id={id("addAs")} defaultValue={values.addAs} options={ADD_AS_OPTIONS} errors={errors?.addAs} />
          <SelectField
            label="Course"
            name="courseId"
            id={id("courseId")}
            defaultValue={values.courseId}
            options={[["", "No course"], ...courses.map((c) => [c.id, c.label] as const)]}
            errors={errors?.courseId}
            hint="Assignments and exams need a course."
          />
        </div>
        <TextField label="Title" name="title" id={id("title")} defaultValue={values.title} maxLength={200} errors={errors?.title} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Date" name="date" id={id("date")} type="date" defaultValue={values.date} errors={errors?.date} hint={`From “${p.dateEvidence}”.`} />
          <TextField
            label="Time"
            name="time"
            id={id("time")}
            type="time"
            defaultValue={values.time}
            errors={errors?.time}
            hint={p.timeEvidence ? `From “${p.timeEvidence}”.` : "Not stated in the announcement. Please enter it."}
          />
        </div>
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Adding…" : "Add"}
        </button>
      </form>
      <form action={dismissSuggestionAction}>
        <input type="hidden" name="id" value={suggestion.id} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <button type="submit" className={buttonStyles.ghost}>Dismiss suggestion</button>
      </form>
    </div>
  );
}
