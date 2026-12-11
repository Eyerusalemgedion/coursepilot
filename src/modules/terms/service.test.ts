import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { TermSchema } from "./schema";
import { createTerm, deleteTerm, getTerm, listTerms, updateTerm } from "./service";

const fall = TermSchema.parse({ name: "Fall 2026", type: "SEMESTER", startDate: "2026-09-01", endDate: "2026-12-20" });
const spring = TermSchema.parse({ name: "Spring 2027", type: "SEMESTER", startDate: "2027-02-01", endDate: "2027-06-15" });

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("term service", () => {
  it("creates terms and lists them newest first, with course counts", async () => {
    const user = await createTestUser("a@example.com");
    const t1 = await createTerm(user.id, fall);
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
    const bobTerm = await createTerm(bob.id, fall);

    expect(await listTerms(alice.id)).toEqual([]);
    expect(await getTerm(alice.id, bobTerm.id)).toBeNull();
    expect(await updateTerm(alice.id, bobTerm.id, spring)).toBe(false);
    expect(await deleteTerm(alice.id, bobTerm.id)).toBe(false);

    const unchanged = await getTerm(bob.id, bobTerm.id);
    expect(unchanged?.name).toBe("Fall 2026");
  });

  it("updates and deletes the owner's term; its courses are kept without a term", async () => {
    const user = await createTestUser("a@example.com");
    const term = await createTerm(user.id, fall);
    const course = await db.course.create({ data: { userId: user.id, termId: term.id, title: "Algorithms" } });

    expect(await updateTerm(user.id, term.id, { ...fall, name: "Autumn 2026" })).toBe(true);
    expect((await getTerm(user.id, term.id))?.name).toBe("Autumn 2026");

    expect(await deleteTerm(user.id, term.id)).toBe(true);
    const kept = await db.course.findUnique({ where: { id: course.id } });
    expect(kept?.termId).toBeNull();
  });
});

describe("term schema", () => {
  it("rejects an end date before the start date", () => {
    const result = TermSchema.safeParse({ name: "X", type: "SEMESTER", startDate: "2026-09-01", endDate: "2026-08-01" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["endDate"]);
  });

  it("requires a name and real dates", () => {
    const result = TermSchema.safeParse({ name: " ", type: "SEMESTER", startDate: "2026-02-31", endDate: "" });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["name", "startDate", "endDate"]));
  });
});
