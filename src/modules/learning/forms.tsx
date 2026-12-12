"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SpaceGlyph, SpaceTile } from "@/components/learning/space-icon";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, inputStyles, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { SPACE_COLORS, SPACE_ICONS, UNDERSTANDING_LEVELS } from "@/lib/learning-spaces";
import { cn } from "@/lib/utils";
import { addGoalAction, addTopicAction, linkCourseAction, renameTopicAction, saveSpaceAction, setUnderstandingAction, updateGoalAction, type LearningFormState } from "./actions";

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

export function AddTopicForm({ scope, parents }: { scope: { kind: "space" | "course"; id: string }; parents: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(addTopicAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { name: "", parentId: "", ...(state?.values ?? {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-3" noValidate>
      <input type="hidden" name="scopeKind" value={scope.kind} />
      <input type="hidden" name="scopeId" value={scope.id} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Topic added.</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Topic" name="name" id="topic-name" defaultValue={v.name} maxLength={120} required errors={errors?.name} hint='For example "CSS Grid" or "Past tense".' />
        <SelectField
          label="Goes under"
          name="parentId"
          id="topic-parent"
          defaultValue={v.parentId}
          options={[["", "Nothing (a main topic)"] as const, ...parents.map((p) => [p.id, p.name] as const)]}
          errors={errors?.parentId}
          hint="Pick a main topic to add a subtopic."
        />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Adding…" : "Add topic"}
      </button>
    </form>
  );
}

export function RenameTopicForm({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(renameTopicAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { name, ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
      <input type="hidden" name="id" value={id} />
      <div className="min-w-0 flex-1">
        <TextField label="Topic name" name="name" id={`topic-name-${id}`} defaultValue={v.name} maxLength={120} required errors={errors?.name ?? (state && !state.ok ? [state.error] : undefined)} />
      </div>
      <button type="submit" disabled={pending} className={`${buttonStyles.secondary} sm:mt-7`}>
        {pending ? "Saving…" : "Rename"}
      </button>
      {state?.ok && <p role="status" className="text-xs text-success sm:mt-9">Renamed.</p>}
    </form>
  );
}

// An explicit "Set" button rather than saving on change: changing a select
// should not submit by itself (WCAG 3.2.2), and it works without JavaScript.
export function UnderstandingForm({ id, name, value }: { id: string; name: string; value: string }) {
  const [pending, setPending] = useState(false);
  return (
    <form action={async (fd) => { setPending(true); try { await setUnderstandingAction(fd); } finally { setPending(false); } }} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`understanding-${id}`} className="sr-only">
        Understanding of {name}
      </label>
      <select id={`understanding-${id}`} name="understanding" defaultValue={value} className={cn(inputStyles, "w-auto py-1 text-xs")}>
        {UNDERSTANDING_LEVELS.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface-muted disabled:opacity-60">
        {pending ? "Saving…" : "Set"}
        <span className="sr-only"> understanding of {name}</span>
      </button>
    </form>
  );
}

export function LinkCourseForm({ spaceId, courses }: { spaceId: string; courses: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<LearningFormState, FormData>(linkCourseAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form key={formKey(state)} action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
      <input type="hidden" name="spaceId" value={spaceId} />
      <div className="min-w-0 flex-1">
        <SelectField
          label="Course"
          name="courseId"
          id="link-course"
          defaultValue=""
          options={[["", "Choose a course"] as const, ...courses.map((c) => [c.id, c.label] as const)]}
          errors={errors?.courseId ?? (state && !state.ok && !errors ? [state.error] : undefined)}
        />
      </div>
      <button type="submit" disabled={pending} className={`${buttonStyles.secondary} sm:mt-7`}>
        {pending ? "Linking…" : "Link course"}
      </button>
      {state?.ok && <p role="status" className="text-xs text-success sm:mt-9">Linked.</p>}
    </form>
  );
}
