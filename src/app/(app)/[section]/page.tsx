import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonStyles } from "@/components/ui/button-styles";
import { findPlannedSection, PLANNED_SECTIONS } from "@/lib/navigation";
import { requireUser } from "@/server/session";

// One honest placeholder page for each section that is planned but not built.
export const dynamicParams = false;

export function generateStaticParams() {
  return PLANNED_SECTIONS.map((s) => ({ section: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[section]">): Promise<Metadata> {
  const section = findPlannedSection((await params).section);
  return { title: section?.label ?? "Not found" };
}

export default async function PlannedSectionPage({ params }: PageProps<"/[section]">) {
  await requireUser();
  const section = findPlannedSection((await params).section);
  if (!section) notFound();

  return (
    <div className="max-w-xl">
      <p className="text-sm font-medium text-primary">Coming in Phase {section.phase}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{section.label}</h1>
      <p className="mt-3 text-muted-foreground">{section.summary}</p>
      <p className="mt-3 text-sm text-muted-foreground">
        This part of CoursePilot is planned but not built yet. Nothing here is saved or shown until it is.
      </p>
      <Link href="/dashboard" className={`${buttonStyles.secondary} mt-6`}>
        Back to dashboard
      </Link>
    </div>
  );
}
