import "server-only";
import { db } from "@/server/db";
import { firstOpenStep, setupChecklist } from "@/lib/setup";
import { getAcademicProfile } from "@/modules/studies/service";

// Guided setup status (ADR-028). Read from the student's own rows each time;
// `Profile.onboardedAt` only records that they hid the dashboard card.

export async function getSetupStatus(userId: string, now: Date = new Date()) {
  const [profile, institutions, termCount, settings] = await Promise.all([
    getAcademicProfile(userId, now),
    db.institution.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { name: true, shortName: true } }),
    db.term.count({ where: { userId } }),
    db.profile.findUnique({ where: { userId }, select: { onboardedAt: true } }),
  ]);
  const items = setupChecklist({
    institutions: institutions.map((i) => i.shortName ?? i.name),
    programs: profile.programs.map((p) => p.name),
    currentTerms: profile.currentTerms.map((t) => t.name),
    hasOtherTerms: termCount > 0,
    activeCourses: profile.activeCourses.length,
  });
  const next = firstOpenStep(items);
  return {
    items,
    next,
    complete: next === null,
    hidden: Boolean(settings?.onboardedAt),
    doneCount: items.filter((i) => i.done).length,
  };
}

/** "Hide this" on the dashboard card. Setup stays reachable from Academic → Studies. */
export async function hideSetupCard(userId: string, now: Date = new Date()) {
  await db.profile.upsert({ where: { userId }, update: { onboardedAt: now }, create: { userId, onboardedAt: now } });
}

