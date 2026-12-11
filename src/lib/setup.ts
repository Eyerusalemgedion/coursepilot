// Guided setup (Phase 2C O5, ADR-028). The checklist is worked out from the
// student's real rows every time, never from stored "done" flags, so it can't
// say something is done when it isn't.

export const SETUP_STEPS = ["institution", "program", "term", "courses"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export const SETUP_STEP_LABELS: Record<SetupStep, string> = {
  institution: "Institution",
  program: "Program",
  term: "Current term",
  courses: "Courses",
};

export type SetupFacts = {
  institutions: string[];
  programs: string[];
  currentTerms: string[];
  /** Terms exist, but none covers today. */
  hasOtherTerms: boolean;
  activeCourses: number;
};

export type SetupItem = { step: SetupStep; label: string; done: boolean; detail: string };

export function setupChecklist(f: SetupFacts): SetupItem[] {
  const names = (xs: string[]) => xs.join(", ");
  return [
    { step: "institution", label: SETUP_STEP_LABELS.institution, done: f.institutions.length > 0, detail: f.institutions.length ? names(f.institutions) : "Not added yet" },
    { step: "program", label: SETUP_STEP_LABELS.program, done: f.programs.length > 0, detail: f.programs.length ? names(f.programs) : "Not added yet" },
    {
      step: "term",
      label: SETUP_STEP_LABELS.term,
      done: f.currentTerms.length > 0,
      detail: f.currentTerms.length ? names(f.currentTerms) : f.hasOtherTerms ? "None of your terms covers today" : "Not added yet",
    },
    {
      step: "courses",
      label: SETUP_STEP_LABELS.courses,
      done: f.activeCourses > 0,
      detail: f.activeCourses === 0 ? "Not added yet" : f.activeCourses === 1 ? "1 course" : `${f.activeCourses} courses`,
    },
  ];
}

/** The first step that isn't done, or null when everything is. */
export function firstOpenStep(items: SetupItem[]): SetupStep | null {
  return items.find((i) => !i.done)?.step ?? null;
}

export function parseSetupStep(value: string | undefined): SetupStep | "done" | null {
  if (value === "done") return "done";
  return (SETUP_STEPS as readonly string[]).includes(value ?? "") ? (value as SetupStep) : null;
}

export function nextSetupStep(step: SetupStep): SetupStep | "done" {
  const i = SETUP_STEPS.indexOf(step);
  return SETUP_STEPS[i + 1] ?? "done";
}

export const setupHref = (step: SetupStep | "done") => `/setup?step=${step}`;

/**
 * Forms on /setup send where to go next. Only setup pages are accepted, so the
 * field can't be used to send a student somewhere else.
 */
export function safeSetupReturn(value: string): string | null {
  return /^\/setup\?step=(institution|program|term|courses|done)$/.test(value) ? value : null;
}
