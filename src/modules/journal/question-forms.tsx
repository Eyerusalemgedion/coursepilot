"use client";

import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, inputStyles } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { REFLECTION_MAX } from "@/lib/journal";
import { cn } from "@/lib/utils";
import { resolveQuestionAction, type JournalFormState } from "./actions";

/**
 * "Mark resolved" for an open question (H6), with an optional answer in the
 * student's own words. Folded away until opened, so a list of questions stays short.
 */
export function ResolveQuestionForm({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState<JournalFormState, FormData>(resolveQuestionAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors?.answer : undefined;
  const answer = state && !state.ok ? (state.values?.answer ?? "") : "";
  const fieldId = `answer-${id}`;
  return (
    <details className="group" open={!!(state && !state.ok)}>
      <summary className={cn(buttonStyles.secondary, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
        Mark resolved<span className="sr-only">: {title}</span>
      </summary>
      <form key={formKey(state)} action={action} className="mt-3 space-y-2" noValidate>
        <input type="hidden" name="id" value={id} />
        {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
        <label htmlFor={fieldId} className="block text-sm font-medium">
          What you found out
        </label>
        <textarea
          id={fieldId}
          name="answer"
          rows={3}
          maxLength={REFLECTION_MAX}
          defaultValue={answer}
          className={inputStyles}
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errors?.length ? `${fieldId}-error` : `${fieldId}-hint`}
        />
        <FieldMessage id={fieldId} errors={errors} hint="Optional. The answer, or where you found it, so future you can look it up." />
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : "Save as resolved"}
        </button>
      </form>
    </details>
  );
}
