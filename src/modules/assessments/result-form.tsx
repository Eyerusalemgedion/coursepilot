"use client";

import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextAreaField, TextField } from "@/components/ui/form";
import { saveResultAction, type ResultFormState } from "./actions";

export type ResultValues = { assessmentId: string; score: string; maxScore: string; grade: string; feedback: string };

// The user types their own mark. CoursePilot never fills this in for them.
export function ResultForm({ initial, hasResult }: { initial: ResultValues; hasResult: boolean }) {
  const [state, action, pending] = useActionState<ResultFormState, FormData>(saveResultAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...initial, ...(state && !state.ok ? state.values : {}) };

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="assessmentId" value={values.assessmentId} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Result saved.</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Your score" name="score" inputMode="decimal" defaultValue={values.score} errors={errors?.score} />
        <TextField label="Out of" name="maxScore" inputMode="decimal" defaultValue={values.maxScore} errors={errors?.maxScore} hint="For example 50 or 100." />
        <TextField label="Grade" name="grade" defaultValue={values.grade} maxLength={20} errors={errors?.grade} hint='Optional, for example "A-" or "Pass".' />
      </div>
      <TextAreaField label="Feedback" name="feedback" defaultValue={values.feedback} maxLength={2000} errors={errors?.feedback} hint="Optional notes from your instructor or for yourself." />
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Saving…" : hasResult ? "Update result" : "Save result"}
      </button>
    </form>
  );
}
