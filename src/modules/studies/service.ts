import "server-only";
import { db } from "@/server/db";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentByDates } from "@/lib/terms";
import { MIN_QUERY_LENGTH, normalizeName, rankMatches } from "@/lib/institution-search";
import type { AcademicYearInput, InstitutionInput, ProgramInput } from "./schema";

// Institutions, programs and academic years (ADR-016). Same ownership pattern
// as the rest of the Academic Hub: `{ id, userId }` on every query, and a
// parent is checked to belong to the same user before linking.

export type WriteResult = { ok: true; id: string } | { ok: false; reason: "not-found" | "parent-not-found" };

// ---- Institutions ----------------------------------------------------------

export async function listInstitutions(userId: string) {
  return db.institution.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    include: {
      programs: {
        orderBy: [{ status: "asc" }, { name: "asc" }],
        include: { academicYears: { orderBy: { startDate: "desc" }, include: { _count: { select: { terms: true } } } } },
      },
    },
  });
}

// ---- Institution search (ADR-030) -------------------------------------------

const DIRECTORY_RESULTS = 8;

/**
 * The student's own institutions and the shared directory, for one search box.
 * Directory entries the student already added are left out of "Directory".
 */
export async function searchInstitutions(userId: string, query: string) {
  if (normalizeName(query).length < MIN_QUERY_LENGTH) return { mine: [], directory: [] };
  const [mine, entries] = await Promise.all([
    db.institution.findMany({ where: { userId }, select: { id: true, name: true, shortName: true, country: true, directoryId: true } }),
    // The directory is a short list, so it is filtered here rather than in SQL.
    db.institutionDirectoryEntry.findMany({
      where: { active: true },
      select: { id: true, name: true, shortName: true, aliases: true, country: true },
    }),
  ]);
  const taken = new Set(mine.map((i) => i.directoryId).filter(Boolean));
  return {
    mine: rankMatches(mine, query),
    directory: rankMatches(entries.filter((e) => !taken.has(e.id)), query).slice(0, DIRECTORY_RESULTS),
  };
}

/**
 * Picking a directory entry creates the student's own Institution row copied
 * from it, with `directoryId` set. Picking it again returns the same row.
 */
export async function addInstitutionFromDirectory(userId: string, entryId: string): Promise<WriteResult> {
  const entry = await db.institutionDirectoryEntry.findFirst({ where: { id: entryId, active: true } });
  if (!entry) return { ok: false, reason: "not-found" };
  const existing = await db.institution.findFirst({ where: { userId, directoryId: entry.id }, select: { id: true } });
  if (existing) return { ok: true, id: existing.id };
  const row = await db.institution.create({
    data: { userId, name: entry.name, shortName: entry.shortName, country: entry.country, website: entry.website, directoryId: entry.id },
    select: { id: true },
  });
  return { ok: true, id: row.id };
}

export async function getInstitution(userId: string, id: string) {
  return db.institution.findFirst({ where: { id, userId } });
}

export async function createInstitution(userId: string, input: InstitutionInput): Promise<WriteResult> {
  // `verified` is never taken from input; it stays false for user-entered rows.
  const row = await db.institution.create({ data: { ...input, userId } });
  return { ok: true, id: row.id };
}

export async function updateInstitution(userId: string, id: string, input: InstitutionInput): Promise<WriteResult> {
  const { count } = await db.institution.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

/** Also deletes its programs and their academic years; terms are kept and unlinked. */
export async function deleteInstitution(userId: string, id: string): Promise<boolean> {
  const { count } = await db.institution.deleteMany({ where: { id, userId } });
  return count === 1;
}

// ---- Programs ----------------------------------------------------------------

export async function getProgram(userId: string, id: string) {
  return db.program.findFirst({ where: { id, userId }, include: { institution: { select: { id: true, name: true } } } });
}

export async function listPrograms(userId: string) {
  return db.program.findMany({
    where: { userId },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    include: { institution: { select: { name: true, shortName: true } } },
  });
}

async function institutionBelongsToUser(userId: string, institutionId: string) {
  return (await db.institution.count({ where: { id: institutionId, userId } })) === 1;
}

export async function createProgram(userId: string, input: ProgramInput): Promise<WriteResult> {
  if (!(await institutionBelongsToUser(userId, input.institutionId))) return { ok: false, reason: "parent-not-found" };
  const row = await db.program.create({ data: { ...input, userId } });
  return { ok: true, id: row.id };
}

export async function updateProgram(userId: string, id: string, input: ProgramInput): Promise<WriteResult> {
  if (!(await institutionBelongsToUser(userId, input.institutionId))) return { ok: false, reason: "parent-not-found" };
  const { count } = await db.program.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

export async function deleteProgram(userId: string, id: string): Promise<boolean> {
  const { count } = await db.program.deleteMany({ where: { id, userId } });
  return count === 1;
}

// ---- Academic years ----------------------------------------------------------

export async function getAcademicYear(userId: string, id: string) {
  return db.academicYear.findFirst({ where: { id, userId }, include: { program: { select: { id: true, name: true } } } });
}

/** For "Academic year" pickers, e.g. on the term form. */
export async function listAcademicYears(userId: string) {
  return db.academicYear.findMany({
    where: { userId },
    orderBy: { startDate: "desc" },
    include: { program: { select: { name: true } } },
  });
}

async function programBelongsToUser(userId: string, programId: string) {
  return (await db.program.count({ where: { id: programId, userId } })) === 1;
}

export async function createAcademicYear(userId: string, input: AcademicYearInput): Promise<WriteResult> {
  if (!(await programBelongsToUser(userId, input.programId))) return { ok: false, reason: "parent-not-found" };
  const row = await db.academicYear.create({ data: { ...input, userId } });
  return { ok: true, id: row.id };
}

export async function updateAcademicYear(userId: string, id: string, input: AcademicYearInput): Promise<WriteResult> {
  if (!(await programBelongsToUser(userId, input.programId))) return { ok: false, reason: "parent-not-found" };
  const { count } = await db.academicYear.updateMany({ where: { id, userId }, data: input });
  return count === 1 ? { ok: true, id } : { ok: false, reason: "not-found" };
}

/** Terms in the year are kept and unlinked (ON DELETE SET NULL). */
export async function deleteAcademicYear(userId: string, id: string): Promise<boolean> {
  const { count } = await db.academicYear.deleteMany({ where: { id, userId } });
  return count === 1;
}

// ---- Academic profile ----------------------------------------------------------

/**
 * Who the student is academically, for features that need to decide what is
 * relevant to them (the planned Academic Inbox, dashboard). Built only from
 * what the student entered; fields they left empty stay null, never guessed.
 */
export async function getAcademicProfile(userId: string, now: Date = new Date()) {
  const [programs, courses, terms, profile] = await Promise.all([
    db.program.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        degreeType: true,
        faculty: true,
        department: true,
        yearOfStudy: true,
        cohort: true,
        institution: { select: { id: true, name: true, shortName: true } },
        academicYears: { select: { id: true, label: true, yearOfStudy: true, startDate: true, endDate: true } },
      },
    }),
    db.course.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { title: "asc" },
      select: { id: true, title: true, code: true },
    }),
    db.term.findMany({
      where: { userId },
      orderBy: [{ startDate: "asc" }, { name: "asc" }],
      select: { id: true, name: true, type: true, startDate: true, endDate: true, academicYear: { select: { id: true, label: true } } },
    }),
    db.profile.findUnique({ where: { userId }, select: { timezone: true } }),
  ]);
  // Dropped courses, so the Inbox can say "you dropped this" instead of "not your course" (ADR-029).
  const dropped = await db.course.findMany({
    where: { userId, status: "DROPPED" },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      code: true,
      changes: { where: { kind: "DROPPED" }, orderBy: { effectiveOn: "desc" }, take: 1, select: { effectiveOn: true } },
    },
  });
  // "Current" comes from the dates the student entered, in their time zone.
  // Between terms there is no current term; nothing is guessed.
  const today = todayDateOnly(now, profile?.timezone ?? "UTC");
  return {
    programs: programs.map(({ academicYears, ...p }) => ({ ...p, currentAcademicYears: currentByDates(academicYears, today) })),
    activeCourses: courses,
    droppedCourses: dropped.map(({ changes, ...c }) => ({ ...c, droppedOn: changes[0] ? formatDateOnly(changes[0].effectiveOn) : null })),
    currentTerms: currentByDates(terms, today),
  };
}
