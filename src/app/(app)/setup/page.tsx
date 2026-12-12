import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { AllDoneIllustration, SetupHero } from "@/components/illustrations/illustrations";
import { toDateOnlyValue, todayDateOnly } from "@/lib/dates";
import { currentByDates } from "@/lib/terms";
import { nextSetupStep, parseSetupStep, SETUP_STEP_LABELS, SETUP_STEPS, setupHref, type SetupStep } from "@/lib/setup";
import { CourseForm } from "@/modules/courses/course-form";
import { CourseListImport } from "@/modules/courses/course-list-import";
import { listCourses } from "@/modules/courses/service";
import { getProfile } from "@/modules/profile/service";
import { getSetupStatus } from "@/modules/setup/service";
import { InstitutionForm, ProgramForm } from "@/modules/studies/forms";
import { InstitutionSearch } from "@/modules/studies/institution-search";
import { listAcademicYears, listInstitutions, searchInstitutions } from "@/modules/studies/service";
import { listTerms } from "@/modules/terms/service";
import { TermForm } from "@/modules/terms/term-form";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Set up your studies" };

// Guided setup (Phase 2C O5, ADR-028): four optional steps on one page. Each
// step saves through the normal forms and services; "Skip for now" just moves
// on. Nothing here needs AI, and everything stays editable in Academic.

const STEP_INTRO: Record<SetupStep, string> = {
  institution: "Where do you study? Search the short list, or type the name your university uses. Either way it's your own entry, and CoursePilot doesn't check it with the university.",
  program: "What are you studying? Only the program name is needed. Faculty, department, year and batch help the Inbox tell which announcements are for you.",
  term: "Which semester or term are you in now? Its dates tell CoursePilot what is current.",
  courses: "Which courses are you taking this term? Paste the list from your registration slip, or add them one at a time. Course codes help the Inbox match announcements.",
};

export default async function SetupPage({ searchParams }: PageProps<"/setup">) {
  const user = await requireUser();
  const params = await searchParams;
  const raw = params.step;
  const query = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const now = new Date();
  const status = await getSetupStatus(user.id, now);
  const requested = parseSetupStep(typeof raw === "string" ? raw : undefined);
  // No step asked for: resume at the first empty one.
  if (!requested) redirect(setupHref(status.next ?? "done"));
  const step = requested;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-center gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Set up your studies</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A few minutes, and every step is optional. You can stop at any point: what you save is kept, and you can change it later in Academic.
          </p>
        </div>
        {/* Hidden on phones so the steps stay above the fold. */}
        <SetupHero className="hidden h-auto w-48 shrink-0 sm:block md:w-56" />
      </header>

      <nav aria-label="Setup steps">
        <ol className="grid gap-2 sm:grid-cols-4">
          {status.items.map((item, i) => {
            const current = item.step === step;
            return (
              <li key={item.step}>
                <Link
                  href={setupHref(item.step)}
                  aria-current={current ? "step" : undefined}
                  className={`flex h-full items-start gap-2 rounded-lg border p-3 text-sm ${current ? "border-primary bg-surface" : "border-border hover:bg-surface-muted"}`}
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium ${item.done ? "bg-primary text-primary-foreground" : "border border-border"}`}
                  >
                    {item.done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{item.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      <span className="sr-only">{item.done ? "Done: " : "To do: "}</span>
                      {item.detail}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      {step === "done" ? <Finished complete={status.complete} next={status.next} /> : <Step step={step} userId={user.id} now={now} query={query} />}
    </div>
  );
}

function Finished({ complete, next }: { complete: boolean; next: SetupStep | null }) {
  return (
    <Card title={complete ? "You're set up" : "That's the end of setup"}>
      <div className="space-y-4 text-sm">
        {complete && <AllDoneIllustration />}
        <p>
          {complete
            ? "CoursePilot now knows your institution, program, current term and courses. The Inbox uses them to sort announcements, and the dashboard shows your deadlines."
            : "Some steps are still empty. That's fine: add them whenever you like, here or in Academic."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard" className={buttonStyles.primary}>
            Go to the dashboard
          </Link>
          {next && (
            <Link href={setupHref(next)} className={buttonStyles.secondary}>
              Fill in {SETUP_STEP_LABELS[next].toLowerCase()}
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}

async function Step({ step, userId, now, query }: { step: SetupStep; userId: string; now: Date; query: string }) {
  const next = nextSetupStep(step);
  const self = setupHref(step);
  const returnTo = setupHref(next);
  let body: React.ReactNode;

  if (step === "institution") {
    const [institutions, results] = await Promise.all([listInstitutions(userId), searchInstitutions(userId, query)]);
    body = (
      <div className="space-y-6">
        {institutions.length > 0 && <SavedList label="Already added" items={institutions.map((i) => i.name)} />}
        <InstitutionSearch action="/setup" hidden={{ step: "institution" }} query={query} results={results} returnTo={returnTo} useMineHref={returnTo} />
        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Not in the list? Add it yourself</h3>
          <InstitutionForm key={query} returnTo={returnTo} initial={{ name: query, shortName: "", country: "", website: "" }} />
        </div>
      </div>
    );
  } else if (step === "program") {
    const institutions = await listInstitutions(userId);
    const programs = institutions.flatMap((i) => i.programs.map((p) => p.name));
    body =
      institutions.length === 0 ? (
        <p className="text-sm">
          A program belongs to an institution.{" "}
          <Link href={setupHref("institution")} className="font-medium text-primary hover:underline">
            Add your institution first
          </Link>
          , or skip this step.
        </p>
      ) : (
        <div className="space-y-4">
          {programs.length > 0 && <SavedList label="Already added" items={programs} />}
          <ProgramForm
            returnTo={returnTo}
            institutions={institutions.map((i) => ({ id: i.id, name: i.name }))}
            initial={{ institutionId: institutions[0].id, name: "", degreeType: "", faculty: "", department: "", yearOfStudy: "", cohort: "", status: "ACTIVE", startDate: "", expectedEndDate: "" }}
          />
        </div>
      );
  } else if (step === "term") {
    const [terms, years] = await Promise.all([listTerms(userId), listAcademicYears(userId)]);
    body = (
      <div className="space-y-4">
        {terms.length > 0 && <SavedList label="Your terms" items={terms.map((t) => t.name)} />}
        <TermForm returnTo={returnTo} years={years.map((y) => ({ id: y.id, label: `${y.label} · ${y.program.name}` }))} />
      </div>
    );
  } else {
    const [courses, terms, profile] = await Promise.all([listCourses(userId, { status: "ACTIVE" }), listTerms(userId), getProfile(userId)]);
    const todayDate = todayDateOnly(now, profile.timezone);
    const today = toDateOnlyValue(todayDate);
    // New courses go in the current term by default.
    const current = currentByDates(terms, todayDate)[0];
    body = (
      <div className="space-y-4">
        {courses.length > 0 && <SavedList label="Your courses" items={courses.map((c) => (c.code ? `${c.code} · ${c.title}` : c.title))} />}
        <CourseListImport key={courses.length} returnTo={self} terms={terms.map((t) => ({ id: t.id, name: t.name }))} defaultTermId={current?.id ?? ""} />
        <h3 className="border-t border-border pt-4 text-sm font-semibold">Or add one course at a time</h3>
        <CourseForm
          // Re-mounts after each save, so the next course starts empty.
          key={courses.length}
          returnTo={self}
          cancelHref={self}
          today={today}
          terms={terms.map((t) => ({ id: t.id, name: t.name }))}
          initial={{ title: "", code: "", description: "", credits: "", status: "ACTIVE", termId: current?.id ?? "" }}
        />
      </div>
    );
  }

  return (
    <Card title={`Step ${SETUP_STEPS.indexOf(step) + 1} of ${SETUP_STEPS.length}: ${SETUP_STEP_LABELS[step]}`} description={STEP_INTRO[step]}>
      <div className="space-y-6">
        {body}
        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 text-sm">
          <Link href={returnTo} className={buttonStyles.ghost}>
            {step === "courses" ? "Finish" : "Skip for now"}
          </Link>
          <Link href="/dashboard" className="text-muted-foreground hover:underline">
            Leave setup
          </Link>
        </div>
      </div>
    </Card>
  );
}

function SavedList({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="rounded-lg bg-surface-muted p-3 text-sm">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <ul className="mt-1 list-inside list-disc">
        {items.map((name, i) => (
          <li key={i}>{name}</li>
        ))}
      </ul>
    </div>
  );
}
