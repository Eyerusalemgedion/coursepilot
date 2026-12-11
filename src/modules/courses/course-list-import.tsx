"use client";

import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, inputStyles, SelectField } from "@/components/ui/form";
import { courseListAction } from "./actions";
import type { CourseListState } from "./course-list";

type Props = {
  terms: { id: string; name: string }[];
  /** The current term, preselected. */
  defaultTermId: string;
  /** Where to go after the courses are added (a /setup step). */
  returnTo?: string;
};

/**
 * "Paste your course list" (O7): paste, check the rows CoursePilot found,
 * then add them. Nothing is saved until "Add these courses".
 */
export function CourseListImport({ terms, defaultTermId, returnTo }: Props) {
  const [state, action, pending] = useActionState<CourseListState, FormData>(courseListAction, undefined);
  const termOptions = [["", "No term"] as const, ...terms.map((t) => [t.id, t.name] as const)];

  if (state?.phase !== "review") {
    return (
      <form action={action} className="space-y-3" noValidate>
        {state?.error && <FormAlert tone="error">{state.error}</FormAlert>}
        <div className="space-y-1.5">
          <label htmlFor="course-list-text" className="block text-sm font-medium">
            Paste your course list
          </label>
          <textarea
            id="course-list-text"
            name="text"
            rows={6}
            defaultValue={state?.text ?? ""}
            className={`${inputStyles} font-mono`}
            aria-describedby="course-list-hint"
            placeholder={"CS401 Distributed Systems 3\nMATH 2010 Linear Algebra II 4"}
          />
          <p id="course-list-hint" className="text-xs text-muted-foreground">
            Copy the table from your registration slip or student portal. Each course needs its code on its line. You&rsquo;ll check everything before it&rsquo;s saved.
          </p>
        </div>
        <input type="hidden" name="termId" value={defaultTermId} />
        <button type="submit" name="intent" value="read" disabled={pending} className={buttonStyles.secondary}>
          {pending ? "Reading…" : "Read the list"}
        </button>
      </form>
    );
  }

  return (
    <form key={JSON.stringify(state)} action={action} className="space-y-4" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <input type="hidden" name="text" value={state.text} />
      <input type="hidden" name="rowCount" value={state.rows.length} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <caption className="mb-2 text-left text-sm text-muted-foreground">
            CoursePilot found {state.rows.length === 1 ? "1 course" : `${state.rows.length} courses`}. Check each row; untick any you don&rsquo;t want. The grey line is what you pasted.
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-2 font-medium">Add</th>
              <th scope="col" className="py-2 pr-2 font-medium">Code</th>
              <th scope="col" className="py-2 pr-2 font-medium">Title</th>
              <th scope="col" className="py-2 font-medium">Credits</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((r, i) => {
              const errors = state.rowErrors?.[i];
              const p = `row-${i}`;
              const label = r.code || `line ${r.line}`;
              return (
                <tr key={i} className="border-b border-border align-top">
                  <td className="py-2 pr-2">
                    <input type="checkbox" id={`${p}-include`} name={`${p}-include`} defaultChecked={r.include} className="mt-2 size-4" aria-label={`Add ${label}`} />
                    <input type="hidden" name={`${p}-source`} value={r.source} />
                    <input type="hidden" name={`${p}-line`} value={r.line} />
                    <input type="hidden" name={`${p}-duplicateOf`} value={r.duplicateOf ?? ""} />
                  </td>
                  <td className="w-32 py-2 pr-2">
                    <input name={`${p}-code`} defaultValue={r.code} aria-label={`Code, line ${r.line}`} aria-invalid={errors?.code ? true : undefined} className={inputStyles} maxLength={30} />
                    {errors?.code && <p className="mt-1 text-xs text-danger">{errors.code.join(" ")}</p>}
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      name={`${p}-title`}
                      defaultValue={r.title}
                      aria-label={`Title, line ${r.line}`}
                      aria-invalid={errors?.title ? true : undefined}
                      className={inputStyles}
                      maxLength={150}
                      placeholder="Type the course title"
                    />
                    {errors?.title && <p className="mt-1 text-xs text-danger">{errors.title.join(" ")}</p>}
                    <p className="mt-1 break-words font-mono text-xs text-muted-foreground">
                      <span className="sr-only">Pasted line {r.line}: </span>
                      {r.source}
                    </p>
                    {r.duplicateOf && <p className="mt-1 text-xs text-muted-foreground">You already have this course: {r.duplicateOf}. Unticked.</p>}
                  </td>
                  <td className="w-24 py-2">
                    <input
                      name={`${p}-credits`}
                      defaultValue={r.credits}
                      inputMode="decimal"
                      aria-label={`Credits, line ${r.line}`}
                      aria-invalid={errors?.credits ? true : undefined}
                      className={inputStyles}
                    />
                    {errors?.credits && <p className="mt-1 text-xs text-danger">{errors.credits.join(" ")}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {state.truncated && <p className="text-sm text-muted-foreground">Only the first 40 courses are shown. Add the rest in a second paste.</p>}

      {state.unrecognised.length > 0 && (
        <details className="rounded-lg border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {state.unrecognised.length === 1 ? "1 line not recognised" : `${state.unrecognised.length} lines not recognised`}
          </summary>
          <p className="mt-2 text-xs text-muted-foreground">These lines have no course code, so nothing was taken from them. Add any course among them by hand below.</p>
          <ul className="mt-2 space-y-1 font-mono text-xs">
            {state.unrecognised.map((u) => (
              <li key={u.line}>
                <span className="text-muted-foreground">Line {u.line}: </span>
                {u.text}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="max-w-xs">
        <SelectField label="Term for these courses" name="termId" id="course-list-term" defaultValue={state.termId} options={termOptions} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" name="intent" value="save" disabled={pending} className={buttonStyles.primary}>
          {pending ? "Adding…" : "Add these courses"}
        </button>
        <button type="submit" name="intent" value="restart" disabled={pending} className={buttonStyles.ghost}>
          Change the pasted text
        </button>
      </div>
    </form>
  );
}
