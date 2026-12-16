"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextAreaField } from "@/components/ui/form";
import type { FormState } from "@/lib/action-result";
import { askAction } from "./actions";
import { MAX_QUESTION_CHARS } from "./schema";

/** The question box. On success the action redirects to the answer, so only failures come back here. */
export function AskForm({ conversationId, label }: { conversationId?: string; label: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(askAction, undefined);
  const values = state && "values" in state ? state.values : undefined;
  return (
    <form action={action} className="space-y-3" key={JSON.stringify(values ?? {})}>
      <input type="hidden" name="conversationId" value={conversationId ?? ""} />
      <TextAreaField
        label={label}
        name="question"
        rows={3}
        maxLength={MAX_QUESTION_CHARS}
        defaultValue={values?.question ?? ""}
        errors={state && !state.ok ? state.fieldErrors?.question : undefined}
        hint="For example: “What did I learn about recursion?” or “What confused me last week?”"
      />
      <div aria-live="polite">{state && !state.ok && !state.fieldErrors?.question && <FormAlert tone="error">{state.error}</FormAlert>}</div>
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        <Sparkles className="size-4" />
        {pending ? "Searching your records…" : "Ask"}
      </button>
    </form>
  );
}
