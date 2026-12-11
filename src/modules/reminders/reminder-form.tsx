"use client";

import { useActionState, useState } from "react";
import { formKey } from "@/lib/action-result";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, SelectField, TextField } from "@/components/ui/form";
import { createReminderAction, type ReminderFormState } from "./actions";
import { REMINDER_WHEN_LABELS, type ReminderTarget } from "./schema";

type Props = { targetType: ReminderTarget; targetId: string; hasDate: boolean; timeZone: string };

export function ReminderForm({ targetType, targetId, hasDate, timeZone }: Props) {
  const [state, action, pending] = useActionState<ReminderFormState, FormData>(createReminderAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const echoed = state && !state.ok ? state.values : undefined;
  const initialWhen = echoed?.when ?? (hasDate ? "1d" : "custom");
  const [when, setWhen] = useState(initialWhen);
  const options = (Object.entries(REMINDER_WHEN_LABELS) as [string, string][]).filter(([k]) => hasDate || k === "custom");

  return (
    <form key={formKey(state)} action={action} className="space-y-3" noValidate>
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Reminder set.</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Remind me" name="when" id="reminder-when" defaultValue={initialWhen} options={options} errors={errors?.when} hint={hasDate ? undefined : "This item has no date, so pick a time."} onValueChange={setWhen} />
        {when === "custom" && (
          <TextField label="Reminder time" name="customAt" id="reminder-customAt" type="datetime-local" defaultValue={echoed?.customAt ?? ""} errors={errors?.customAt} hint={timeZone.replaceAll("_", " ")} />
        )}
      </div>
      {when !== "custom" && <input type="hidden" name="customAt" value="" />}
      <button type="submit" disabled={pending} className={buttonStyles.secondary}>
        {pending ? "Saving…" : "Set reminder"}
      </button>
    </form>
  );
}
