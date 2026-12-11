"use client";

import Link from "next/link";
import { useActionState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextAreaField, TextField } from "@/components/ui/form";
import { addAnnouncementAction, type PasteFormState } from "./actions";
import { TEXT_MAX } from "./schema";

const EMPTY = { text: "", sourceLabel: "", originalUrl: "", postedOn: "" };

export function PasteForm() {
  const [state, action, pending] = useActionState<PasteFormState, FormData>(addAnnouncementAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = { ...EMPTY, ...(state && !state.ok ? state.values : {}) };

  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && (
        <FormAlert tone="success">
          Added “{state.data.title}” to your inbox. <Link href={`/inbox/${state.data.id}`} className="font-medium underline">Open it</Link>
        </FormAlert>
      )}
      <TextAreaField
        label="Announcement text"
        name="text"
        id="paste-text"
        rows={6}
        maxLength={TEXT_MAX}
        defaultValue={values.text}
        errors={errors?.text}
        hint="Copy the whole message from Telegram, email, Moodle or anywhere else. It's kept exactly as you paste it."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Where it came from" name="sourceLabel" id="paste-source" maxLength={100} defaultValue={values.sourceLabel} errors={errors?.sourceLabel} hint='Optional, e.g. "CS department Telegram".' />
        <TextField label="Link to the original" name="originalUrl" id="paste-url" type="url" defaultValue={values.originalUrl} errors={errors?.originalUrl} hint="Optional." />
        <TextField label="Date posted" name="postedOn" id="paste-date" type="date" defaultValue={values.postedOn} errors={errors?.postedOn} hint="Optional. Today if empty." />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Adding…" : "Add to inbox"}
      </button>
    </form>
  );
}
