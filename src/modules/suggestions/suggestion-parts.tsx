"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Undo2 } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextField } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";
import { batchSuggestionsAction, decideSuggestionAction, undoSuggestionAction, type SuggestionActionState } from "./actions";

// Client parts of the Suggestions page (A3, ADR-044). The sentence describing
// each suggestion is built on the server (page.tsx) and passed in as `children`.

export const BATCH_FORM_ID = "suggestions-batch";

/** "Accept selected" / "Dismiss selected". The checkboxes live on the cards and join this form by its id. */
export function BatchBar({ count }: { count: number }) {
  const [state, action, pending] = useActionState<ActionResult<string> | undefined, FormData>(batchSuggestionsAction, undefined);
  return (
    <div className="space-y-2">
      <form id={BATCH_FORM_ID} action={action} className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">
          {count === 1 ? "1 suggestion waits for you." : `${count} suggestions wait for you.`} Select some to handle them together.
        </p>
        <button type="submit" name="intent" value="accept" disabled={pending} className={buttonStyles.secondary}>
          Accept selected
        </button>
        <button type="submit" name="intent" value="dismiss" disabled={pending} className={buttonStyles.ghost}>
          Dismiss selected
        </button>
      </form>
      <div aria-live="polite">{state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}</div>
    </div>
  );
}

export function SelectBox({ id, label }: { id: string; label: string }) {
  return (
    <input
      type="checkbox"
      name="ids"
      value={id}
      form={BATCH_FORM_ID}
      aria-label={`Select: ${label}`}
      className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
    />
  );
}

type DecideProps = {
  id: string;
  // CREATE_TOPIC: the proposed name, which the student can change first.
  topicName?: string;
  acceptLabel: string;
  // Where to go after a decision; the Suggestions page if left out.
  returnTo?: string;
};

/** Accept (optionally after changing the topic name) or dismiss one AI suggestion. */
export function DecideForm({ id, topicName, acceptLabel, returnTo }: DecideProps) {
  const [state, action, pending] = useActionState<SuggestionActionState, FormData>(decideSuggestionAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const name = state && !state.ok && state.values?.name !== undefined ? state.values.name : topicName;
  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {state && !state.ok && !errors?.name && <FormAlert tone="error">{state.error}</FormAlert>}
      {topicName !== undefined && (
        <TextField label="Topic name" name="name" id={`sg-${id}-name`} defaultValue={name} maxLength={120} errors={errors?.name} hint="You can change it before adding." />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="intent" value="accept" disabled={pending} className={buttonStyles.primary}>
          {acceptLabel}
        </button>
        <button type="submit" name="intent" value="dismiss" disabled={pending} className={buttonStyles.ghost}>
          Dismiss
        </button>
      </div>
    </form>
  );
}

/** Undo on something AI did on its own. */
export function UndoForm({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState<ActionResult<string> | undefined, FormData>(undoSuggestionAction, undefined);
  return (
    <div className="space-y-2">
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" disabled={pending} className={buttonStyles.secondary} aria-label={`Undo: ${label}`}>
          <Undo2 className="size-4" />
          Undo
        </button>
      </form>
      <div aria-live="polite">{state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}</div>
    </div>
  );
}

export function SeeIt({ href }: { href: string }) {
  return (
    <Link href={href} className="text-sm font-medium text-primary hover:underline">
      See it
    </Link>
  );
}
