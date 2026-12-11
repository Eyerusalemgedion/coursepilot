import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { TermSchema } from "./schema";
import { createTerm, deleteTerm, getTerm, listTerms, updateTerm } from "./service";

const fall = TermSchema.parse({ name: "Fall 2026", type: "SEMESTER", startDate: "2026-09-01", endDate: "2026-12-20", academicYearId: "" });
const spring = TermSchema.parse({ name: "Spring 2027", type: "SEMESTER", startDate: "2027-02-01", endDate: "2027-06-15", academicYearId: "" });

async function made(p: ReturnType<typeof createTerm>) {
  const r = await p;
  if (!r.ok) throw new Error("setup failed");
  return { id: r.id };
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("term service", () => {
  it("creates terms and lists them newest first, with course counts", async () => {
    const user = await createTestUser("a@example.com");
    const t1 = await made(createTerm(user.id, fall));
    await createTerm(user.id, spring);
    await db.course.create({ data: { userId: user.id, termId: t1.id, title: "Algorithms" } });

    const terms = await listTerms(user.id);
    expect(terms.map((t) => t.name)).toEqual(["Spring 2027", "Fall 2026"]);
    expect(terms[1]._count.courses).toBe(1);
    // Calendar dates are stored as plain dates.
    expect(terms[1].startDate.toISOString()).toBe("2026-09-01T00:00:00.000Z");
  });

  it("never reads, updates or deletes another user's term (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobTerm = await made(createTerm(bob.id, fall));

    expect(await listTerms(alice.id)).toEqual([]);
    expect(await getTerm(alice.id, bobTerm.id)).toBeNull();
    expect(await updateTerm(alice.id, bobTerm.id, spring)).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteTerm(alice.id, bobTerm.id)).toBe(false);

    const unchanged = await getTerm(bob.id, bobTerm.id);
    expect(unchanged?.name).toBe("Fall 2026");
  });

  it("refuses to put a term under another user's academic year", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const inst = await db.institution.create({ data: { userId: bob.id, name: "Bob U" } });
    const prog = await db.program.create({ data: { userId: bob.id, institutionId: inst.id, name: "CS" } });
    const year = await db.academicYear.create({
      data: { userId: bob.id, programId: prog.id, label: "2026/27", startDate: new Date("2026-09-01"), endDate: new Date("2027-07-01") },
    });
    expect(await createTerm(alice.id, { ...fall, academicYearId: year.id })).toEqual({ ok: false, reason: "year-not-found" });
  });

  it("updates and deletes the owner's term; its courses are kept without a term", async () => {
    const user = await createTestUser("a@example.com");
    const term = await made(createTerm(user.id, fall));
    const course = await db.course.create({ data: { userId: user.id, termId: term.id, title: "Algorithms" } });

    expect((await updateTerm(user.id, term.id, { ...fall, name: "Autumn 2026" })).ok).toBe(true);
    expect((await getTerm(user.id, term.id))?.name).toBe("Autumn 2026");

    expect(await deleteTerm(user.id, term.id)).toBe(true);
    const kept = await db.course.findUnique({ where: { id: course.id } });
    expect(kept?.termId).toBeNull();
  });
});

describe("term schema", () => {
  it("rejects an end date before the start date", () => {
    const result = TermSchema.safeParse({ name: "X", type: "SEMESTER", startDate: "2026-09-01", endDate: "2026-08-01", academicYearId: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["endDate"]);
  });

  it("requires a name and real dates", () => {
    const result = TermSchema.safeParse({ name: " ", type: "SEMESTER", startDate: "2026-02-31", endDate: "", academicYearId: "" });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "startDate", "endDate"]));
  });
});
