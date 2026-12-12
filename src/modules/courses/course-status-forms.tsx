"use client";

import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { deleteCourseAction, dropCourseAction, readdCourseAction, type CourseFormState } from "./actions";

// Drop, re-add and delete (ADR-029). Drop and re-add keep every record and
// write a history entry; delete is permanent and needs the title typed.

type Impact = { openAssignments: number; assessments: number; openTasks: number; reminders: number };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function impactSentence(impact: Impact) {
  const items = [
    impact.openAssignments && plural(impact.openAssignments, "open assignment"),
    impact.assessments && plural(impact.assessments, "exam or quiz", "exams or quizzes"),
    impact.openTasks && plural(impact.openTasks, "open task"),
  ].filter(Boolean) as string[];
  const kept = items.length > 0 ? `${items.join(", ")} will stay on this page but leave your upcoming lists.` : "Nothing on this course is open.";
  const reminders = impact.reminders > 0 ? ` ${plural(impact.reminders, "reminder")} will be dismissed.` : "";
  return `${kept}${reminders} Completed work, results and links stay as they are.`;
}

export function DropCourseForm({ courseId, today, impact }: { courseId: string; today: string; impact: Impact }) {
  const [state, action, pending] = useActionState<CourseFormState, FormData>(dropCourseAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { on: today, note: "", ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={courseId} />
      <p className="text-sm text-muted-foreground">
        Use this when you are no longer enrolled. {impactSentence(impact)}
      </p>
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Dropped on" name="on" id="drop-on" type="date" defaultValue={v.on} required errors={errors?.on} />
        <TextField label="Note" name="note" id="drop-note" defaultValue={v.note} maxLength={300} errors={errors?.note} hint="Optional, for example why." />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.secondary}>
        {pending ? "Dropping…" : "Drop course"}
      </button>
    </form>
  );
}

export function ReaddCourseForm({ courseId, today }: { courseId: string; today: string }) {
  const [state, action, pending] = useActionState<CourseFormState, FormData>(readdCourseAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { on: today, note: "", ...(state && !state.ok ? state.values : {}) };
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={courseId} />
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Added again on" name="on" id="readd-on" type="date" defaultValue={v.on} required errors={errors?.on} />
        <TextField label="Note" name="note" id="readd-note" defaultValue={v.note} maxLength={300} errors={errors?.note} hint="Optional." />
      </div>
      <button type="submit" disabled={pending} className={buttonStyles.secondary}>
        {pending ? "Saving…" : "Add course again"}
      </button>
    </form>
  );
}

export function DeleteCourseForm({ courseId, title }: { courseId: string; title: string }) {
  const [state, action, pending] = useActionState<CourseFormState, FormData>(deleteCourseAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <form key={formKey(state)} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={courseId} />
      <p className="text-sm text-muted-foreground">
        This permanently removes the course with its assignments, exams, results, reminders, topics and history. Linked Learning Spaces are kept and just unlinked. It can&apos;t be undone. To keep
        the record, drop the course instead.
      </p>
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        label={`Type "${title}" to confirm`}
        name="confirmTitle"
        id="delete-confirm"
        autoComplete="off"
        defaultValue={state && !state.ok ? (state.values?.confirmTitle ?? "") : ""}
        errors={errors?.confirmTitle}
      />
      <button type="submit" disabled={pending} className={`${buttonStyles.secondary} text-danger`}>
        {pending ? "Deleting…" : "Delete course permanently"}
      </button>
    </form>
  );
}
