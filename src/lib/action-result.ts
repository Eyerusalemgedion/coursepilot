// The shape every server action returns. The UI can trust `ok: true` to mean
// the change really happened; anything else carries a message to show.
export type FieldErrors = Record<string, string[] | undefined>;

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export function fail(error: string, fieldErrors?: FieldErrors): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

// State for a form that uses useActionState. `values` echoes back what the
// user typed, because React resets a form after its action runs.
export type FormState<T = undefined> =
  | (ActionResult<T> & { values?: Record<string, string> })
  | undefined;
