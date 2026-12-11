import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { AcademicYearSchema, InstitutionSchema, ProgramSchema } from "./schema";
import {
  createAcademicYear,
  createInstitution,
  createProgram,
  deleteAcademicYear,
  deleteInstitution,
  deleteProgram,
  getAcademicProfile,
  getAcademicYear,
  getInstitution,
  getProgram,
  listInstitutions,
  updateAcademicYear,
  updateInstitution,
  updateProgram,
} from "./service";

const inst = (o: Record<string, string> = {}) =>
  InstitutionSchema.parse({ name: "Addis Ababa University", shortName: "AAU", country: "Ethiopia", website: "", ...o });
const prog = (institutionId: string, o: Record<string, string> = {}) =>
  ProgramSchema.parse({
    institutionId,
    name: "Computer Science",
    degreeType: "BSc",
    faculty: "Technology",
    department: "Computer Science",
    yearOfStudy: "4",
    cohort: "",
    status: "ACTIVE",
    startDate: "",
    expectedEndDate: "",
    ...o,
  });
const year = (programId: string, o: Record<string, string> = {}) =>
  AcademicYearSchema.parse({ programId, label: "2026/27", yearOfStudy: "4", startDate: "2026-09-01", endDate: "2027-07-15", ...o });

async function ok(p: Promise<{ ok: boolean; id?: string }>) {
  const r = await p;
  if (!r.ok || !r.id) throw new Error("setup failed");
  return r.id;
}

async function seed(userId: string) {
  const institutionId = await ok(createInstitution(userId, inst()));
  const programId = await ok(createProgram(userId, prog(institutionId)));
  const yearId = await ok(createAcademicYear(userId, year(programId)));
  return { institutionId, programId, yearId };
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("studies service", () => {
  it("builds institution -> program -> academic year, and never marks a user-entered institution verified", async () => {
    const user = await createTestUser("a@example.com");
    const { yearId } = await seed(user.id);
    await db.term.create({ data: { userId: user.id, academicYearId: yearId, name: "Semester 1", startDate: new Date("2026-09-01"), endDate: new Date("2027-01-31") } });

    const [i] = await listInstitutions(user.id);
    expect(i).toMatchObject({ name: "Addis Ababa University", verified: false });
    expect(i.programs[0]).toMatchObject({ name: "Computer Science", yearOfStudy: 4 });
    expect(i.programs[0].academicYears[0]).toMatchObject({ label: "2026/27", _count: { terms: 1 } });
  });

  it("returns an academic profile from active programs and courses only", async () => {
    const user = await createTestUser("a@example.com");
    const { institutionId } = await seed(user.id);
    await ok(createProgram(user.id, prog(institutionId, { name: "Old diploma", status: "COMPLETED" })));
    await db.course.create({ data: { userId: user.id, title: "Compilers", code: "CS401" } });
    await db.course.create({ data: { userId: user.id, title: "Finished", status: "COMPLETED" } });

    const profile = await getAcademicProfile(user.id);
    expect(profile.programs).toHaveLength(1);
    expect(profile.programs[0]).toMatchObject({
      name: "Computer Science",
      department: "Computer Science",
      yearOfStudy: 4,
      institution: { name: "Addis Ababa University", shortName: "AAU" },
    });
    expect(profile.activeCourses).toEqual([expect.objectContaining({ title: "Compilers", code: "CS401" })]);
  });

  it("stores the batch or cohort as typed, and leaves it empty when skipped", async () => {
    const user = await createTestUser("a@example.com");
    const { institutionId } = await seed(user.id);
    const id = await ok(createProgram(user.id, prog(institutionId, { name: "Software Engineering", cohort: "  2016 E.C. batch " })));
    expect((await getProgram(user.id, id!))?.cohort).toBe("2016 E.C. batch");
    expect(prog(institutionId).cohort ?? null).toBeNull();
  });

  it("works out the current term and academic year from their dates in the student's time zone", async () => {
    const user = await createTestUser("a@example.com");
    await db.profile.create({ data: { userId: user.id, timezone: "Africa/Addis_Ababa" } });
    const { institutionId } = await seed(user.id);
    const programId = await ok(createProgram(user.id, prog(institutionId, { name: "Software Engineering" })));
    const yearId = await ok(createAcademicYear(user.id, year(programId!, { label: "2026/27", startDate: "2026-09-01", endDate: "2027-07-15" })));
    await db.term.create({ data: { userId: user.id, academicYearId: yearId, name: "Semester I", startDate: new Date("2026-09-07"), endDate: new Date("2027-01-15") } });
    await db.term.create({ data: { userId: user.id, name: "Semester II", startDate: new Date("2027-02-01"), endDate: new Date("2027-06-20") } });

    // 22:30 UTC on 14 Jan is 15 Jan in Addis Ababa: still Semester I.
    const during = await getAcademicProfile(user.id, new Date("2027-01-14T22:30:00Z"));
    expect(during.currentTerms.map((t) => t.name)).toEqual(["Semester I"]);
    expect(during.currentTerms[0].academicYear?.label).toBe("2026/27");
    const se = during.programs.find((p) => p.name === "Software Engineering")!;
    expect(se.currentAcademicYears.map((y) => y.label)).toEqual(["2026/27"]);

    // Between semesters there is no current term; nothing is guessed.
    expect((await getAcademicProfile(user.id, new Date("2027-01-25T09:00:00Z"))).currentTerms).toEqual([]);
  });

  it("deleting an institution removes its programs and years but keeps terms", async () => {
    const user = await createTestUser("a@example.com");
    const { institutionId, yearId } = await seed(user.id);
    const term = await db.term.create({ data: { userId: user.id, academicYearId: yearId, name: "S1", startDate: new Date("2026-09-01"), endDate: new Date("2027-01-31") } });
    expect(await deleteInstitution(user.id, institutionId)).toBe(true);
    expect(await db.program.count()).toBe(0);
    expect(await db.academicYear.count()).toBe(0);
    expect((await db.term.findUnique({ where: { id: term.id } }))?.academicYearId).toBeNull();
  });

  it("never reads, changes, links to or deletes another user's studies (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const mine = await seed(alice.id);
    const bobs = await seed(bob.id);

    expect(await getInstitution(alice.id, bobs.institutionId)).toBeNull();
    expect(await getProgram(alice.id, bobs.programId)).toBeNull();
    expect(await getAcademicYear(alice.id, bobs.yearId)).toBeNull();
    expect((await listInstitutions(alice.id)).map((i) => i.id)).toEqual([mine.institutionId]);

    expect(await updateInstitution(alice.id, bobs.institutionId, inst({ name: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await updateProgram(alice.id, bobs.programId, prog(mine.institutionId))).toEqual({ ok: false, reason: "not-found" });
    expect(await updateAcademicYear(alice.id, bobs.yearId, year(mine.programId))).toEqual({ ok: false, reason: "not-found" });

    // Linking to someone else's parent is refused.
    expect(await createProgram(alice.id, prog(bobs.institutionId))).toEqual({ ok: false, reason: "parent-not-found" });
    expect(await createAcademicYear(alice.id, year(bobs.programId))).toEqual({ ok: false, reason: "parent-not-found" });
    expect(await updateProgram(alice.id, mine.programId, prog(bobs.institutionId))).toEqual({ ok: false, reason: "parent-not-found" });

    expect(await deleteAcademicYear(alice.id, bobs.yearId)).toBe(false);
    expect(await deleteProgram(alice.id, bobs.programId)).toBe(false);
    expect(await deleteInstitution(alice.id, bobs.institutionId)).toBe(false);
    expect((await getInstitution(bob.id, bobs.institutionId))?.name).toBe("Addis Ababa University");
    expect((await getAcademicProfile(alice.id)).programs.map((p) => p.id)).toEqual([mine.programId]);
    await db.term.create({ data: { userId: bob.id, name: "Bob's term", startDate: new Date("2000-01-01"), endDate: new Date("2100-01-01") } });
    expect((await getAcademicProfile(alice.id)).currentTerms).toEqual([]);
  });
});

describe("studies schemas", () => {
  it("only accepts http(s) websites", () => {
    expect(inst({ website: "https://aau.edu.et" }).website).toBe("https://aau.edu.et/");
    expect(InstitutionSchema.safeParse({ name: "X", shortName: "", country: "", website: "javascript:alert(1)" }).success).toBe(false);
  });

  it("checks year of study and date order", () => {
    expect(ProgramSchema.safeParse({ ...prog("i"), institutionId: "i", yearOfStudy: "0", startDate: "", expectedEndDate: "", status: "ACTIVE" }).success).toBe(false);
    expect(
      AcademicYearSchema.safeParse({ programId: "p", label: "2026/27", yearOfStudy: "", startDate: "2026-09-01", endDate: "2026-01-01" }).error?.issues[0].path,
    ).toEqual(["endDate"]);
  });
});
