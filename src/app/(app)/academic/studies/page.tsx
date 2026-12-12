import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { InstitutionBadge } from "@/components/illustrations/institution-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateOnly } from "@/lib/dates";
import { deleteAcademicYearAction, deleteInstitutionAction, deleteProgramAction } from "@/modules/studies/actions";
import { InstitutionForm } from "@/modules/studies/forms";
import { PROGRAM_STATUS_LABELS } from "@/modules/studies/schema";
import { InstitutionSearch } from "@/modules/studies/institution-search";
import { listInstitutions, searchInstitutions } from "@/modules/studies/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Your studies" };

const iconButton = `${buttonStyles.ghost} px-2`;

export default async function StudiesPage({ searchParams }: PageProps<"/academic/studies">) {
  const user = await requireUser();
  const q = (await searchParams).q;
  const query = typeof q === "string" ? q.slice(0, 100) : "";
  const [institutions, results] = await Promise.all([listInstitutions(user.id), searchInstitutions(user.id, query)]);

  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: "Academic", href: "/academic" }, { label: "Your studies" }]} />
        <h1 className="text-2xl font-semibold tracking-tight">Your studies</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Where you study, your program and its academic years. All of this is optional, and only what you type here is used.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/setup" className="font-medium text-primary hover:underline">Use the guided setup</Link>
          <span className="text-muted-foreground"> to add your institution, program, term and courses step by step.</span>
        </p>
      </div>

      {institutions.length === 0 ? (
        <EmptyState illustration="studies" message="No institution yet. Add your university or school below, then your program." />
      ) : (
        <ul className="space-y-4">
          {institutions.map((inst) => (
            <li key={inst.id} className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <InstitutionBadge name={inst.name} shortName={inst.shortName} />
                  <div>
                    <h2 className="text-lg font-semibold">
                      {inst.name}
                      {inst.shortName && <span className="ml-2 text-sm font-normal text-muted-foreground">({inst.shortName})</span>}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {inst.country && <span>{inst.country}</span>}
                      {inst.website && (
                        <a href={inst.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
                          Website <ExternalLink className="size-3" />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                      <span>{inst.directoryId ? "From directory" : "Added by you"}</span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Link href={`/academic/studies/programs/new?institutionId=${inst.id}`} className={buttonStyles.secondary}>
                    <Plus className="size-4" />
                    Add program
                  </Link>
                  <Link href={`/academic/studies/institutions/${inst.id}/edit`} className={iconButton}>
                    <Pencil className="size-4" />
                    <span className="sr-only">Edit {inst.name}</span>
                  </Link>
                  <ConfirmSubmit
                    action={deleteInstitutionAction}
                    fields={{ id: inst.id }}
                    confirmMessage={`Delete "${inst.name}" with its programs and academic years? Your terms and courses are kept.`}
                    className={`${iconButton} hover:text-danger`}
                  >
                    <Trash2 className="size-4" />
                    <span className="sr-only">Delete {inst.name}</span>
                  </ConfirmSubmit>
                </div>
              </div>

              {inst.programs.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">No programs yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {inst.programs.map((p) => (
                    <li key={p.id} className="rounded-lg border border-border p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="flex flex-wrap items-center gap-2 font-medium">
                            {[p.degreeType, p.name].filter(Boolean).join(" ")}
                            <Badge>{PROGRAM_STATUS_LABELS[p.status]}</Badge>
                          </h3>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {[p.faculty, p.department, p.yearOfStudy ? `Year ${p.yearOfStudy}` : null, p.cohort].filter(Boolean).join(" · ") || "No faculty, department, year or batch entered"}
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <Link href={`/academic/studies/years/new?programId=${p.id}`} className={buttonStyles.secondary}>
                            <Plus className="size-4" />
                            Add academic year
                          </Link>
                          <Link href={`/academic/studies/programs/${p.id}/edit`} className={iconButton}>
                            <Pencil className="size-4" />
                            <span className="sr-only">Edit {p.name}</span>
                          </Link>
                          <ConfirmSubmit
                            action={deleteProgramAction}
                            fields={{ id: p.id }}
                            confirmMessage={`Delete the program "${p.name}" and its academic years? Your terms and courses are kept.`}
                            className={`${iconButton} hover:text-danger`}
                          >
                            <Trash2 className="size-4" />
                            <span className="sr-only">Delete {p.name}</span>
                          </ConfirmSubmit>
                        </div>
                      </div>
                      {p.academicYears.length > 0 && (
                        <ul className="mt-3 divide-y divide-border rounded-md border border-border">
                          {p.academicYears.map((y) => (
                            <li key={y.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                              <span>
                                <span className="font-medium">{y.label}</span>
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {[y.yearOfStudy ? `Year ${y.yearOfStudy}` : null, `${formatDateOnly(y.startDate)} to ${formatDateOnly(y.endDate)}`, `${y._count.terms} term${y._count.terms === 1 ? "" : "s"}`]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </span>
                              <span className="flex gap-1">
                                <Link href={`/academic/studies/years/${y.id}/edit`} className={iconButton}>
                                  <Pencil className="size-4" />
                                  <span className="sr-only">Edit {y.label}</span>
                                </Link>
                                <ConfirmSubmit
                                  action={deleteAcademicYearAction}
                                  fields={{ id: y.id }}
                                  confirmMessage={`Delete the academic year "${y.label}"? Its terms are kept.`}
                                  className={`${iconButton} hover:text-danger`}
                                >
                                  <Trash2 className="size-4" />
                                  <span className="sr-only">Delete {y.label}</span>
                                </ConfirmSubmit>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <Card title="Add an institution" description="Your university, college or school. CoursePilot does not check or verify it.">
        <div className="space-y-6">
          <InstitutionSearch action="/academic/studies" query={query} results={results} />
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Not in the list? Add it yourself</h3>
            <InstitutionForm key={query} initial={{ name: query, shortName: "", country: "", website: "" }} />
          </div>
        </div>
      </Card>
    </div>
  );
}
