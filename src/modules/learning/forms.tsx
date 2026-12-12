"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SpaceGlyph, SpaceTile } from "@/components/learning/space-icon";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, TextAreaField, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { SPACE_COLORS, SPACE_ICONS } from "@/lib/learning-spaces";
import { cn } from "@/lib/utils";
import { addGoalAction, saveSpaceAction, updateGoalAction, type LearningFormState } from "./actions";

export type SpaceValues = { title: string; description: string; icon: string; color: string };

// Radio buttons styled as tiles. The real <input type="radio"> stays in the
// page (visually hidden), so arrow keys, Tab and screen readers work as for any
// radio group; the focus ring is drawn on the tile around it.
const choice =
  "relative flex cursor-pointer items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

export function SpaceForm({ id, initial }: { id?: string; initial: SpaceValues }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(saveSpaceAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { ...initial, ...(state && !state.ok ? state.values : {}) };
  return <SpaceFormFields key={formKey(state)} id={id} v={v} action={action} pending={pending} state={state} errors={errors} />;
}

function SpaceFormFields({
  id,
  v,
  action,
  pending,
  state,
  errors,
}: {
  id?: string;
  v: SpaceValues;
  action: (formData: FormData) => void;
  pending: boolean;
  state: LearningFormState;
  errors?: Record<string, string[] | undefined>;
}) {
  // Only used for the live preview; the radios themselves are the form values.
  const [icon, setIcon] = useState(v.icon);
  const [color, setColor] = useState(v.color);
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}

      <div className="flex items-start gap-4">
        <div className="pt-7">
          <SpaceTile icon={icon} color={color} size="lg" />
        </div>
        <div className="min-w-0 flex-1">
          <TextField
            label="Name"
            name="title"
            id="space-title"
            defaultValue={v.title}
            maxLength={80}
            required
            errors={errors?.title}
            hint='What you are learning, for example "Web Development" or "English".'
          />
        </div>
      </div>

      <TextAreaField label="Description" name="description" id="space-description" defaultValue={v.description} maxLength={500} errors={errors?.description} hint="Optional. Why you are learning it, or what it covers." />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Icon</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2" aria-describedby={errors?.icon ? "space-icon-error" : undefined}>
          {SPACE_ICONS.map(([name, label]) => (
            <label key={name} className={cn(choice, "size-11")} title={label}>
              <input type="radio" name="icon" value={name} defaultChecked={v.icon === name} onChange={() => setIcon(name)} className="sr-only" />
              <SpaceGlyph icon={name} className="size-5" />
              <span className="sr-only">{label}</span>
            </label>
          ))}
        </div>
        <FieldMessage id="space-icon" errors={errors?.icon} />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {SPACE_COLORS.map(([name, label, tile]) => (
            <label key={name} className={cn(choice, "gap-2 px-3 py-2 text-sm")}>
              <input type="radio" name="color" value={name} defaultChecked={v.color === name} onChange={() => setColor(name)} className="sr-only" />
              {/* Swatch: the colour's tint with its strong shade as a dot, like the tile itself. */}
              <span className={cn("inline-flex size-5 items-center justify-center rounded-full", tile)} aria-hidden="true">
                <span className="size-2.5 rounded-full bg-current" />
              </span>
              {label}
            </label>
          ))}
        </div>
        <FieldMessage id="space-color" errors={errors?.color} />
      </fieldset>

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Saving…" : id ? "Save changes" : "Create space"}
        </button>
        <Link href={id ? `/learn/${id}` : "/learn"} className={buttonStyles.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function AddGoalForm({ spaceId }: { spaceId: string }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(addGoalAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { title: "", targetDate: "", ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-3" noValidate>
      <input type="hidden" name="spaceId" value={spaceId} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Goal added.</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <TextField label="Goal" name="title" id="goal-title" defaultValue={v.title} maxLength={160} required errors={errors?.title} hint='For example "Build a portfolio site".' />
        <TextField label="Target date" name="targetDate" id="goal-target" type="date" defaultValue={v.targetDate} errors={errors?.targetDate} hint="Optional." />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Adding…" : "Add goal"}
      </button>
    </form>
  );
}

/** Edit a goal in place, inside a <details> on the goal's row. */
export function EditGoalForm({ id, title, targetDate }: { id: string; title: string; targetDate: string }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(updateGoalAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { title, targetDate, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Goal saved.</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <TextField label="Goal" name="title" id={`goal-title-${id}`} defaultValue={v.title} maxLength={160} required errors={errors?.title} />
        <TextField label="Target date" name="targetDate" id={`goal-target-${id}`} type="date" defaultValue={v.targetDate} errors={errors?.targetDate} />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.secondary}>
        {pending ? "Saving…" : "Save goal"}
      </button>
    </form>
  );
}
