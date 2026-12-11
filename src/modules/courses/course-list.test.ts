import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { parseCourseList } from "@/lib/course-list";
import { toReviewRow } from "./course-list";
import { CourseSchema } from "./schema";
import { createCourses, existingCourseCodes } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const input = (title: string, code: string, termId = "") =>
  CourseSchema.parse({ title, code, description: "", credits: "3", status: "ACTIVE", termId });

describe("adding a pasted course list (O7)", () => {
  it("adds every row with an 'Added' history entry", async () => {
    const user = await createTestUser("a@example.com");
    const term = await db.term.create({ data: { userId: user.id, name: "Semester I", type: "SEMESTER", startDate: new Date("2026-09-01"), endDate: new Date("2027-01-31") } });
    const r = await createCourses(user.id, [input("Distributed Systems", "CS401", term.id), input("Databases", "CS305", term.id)], {
      addedOn: new Date("2026-09-05T00:00:00Z"),
    });
    expect(r.ok).toBe(true);
    const courses = await db.course.findMany({ where: { userId: user.id }, include: { changes: true }, orderBy: { title: "asc" } });
    expect(courses.map((c) => [c.title, c.code, c.termId, c.status])).toEqual([
      ["Databases", "CS305", term.id, "ACTIVE"],
      ["Distributed Systems", "CS401", term.id, "ACTIVE"],
    ]);
    expect(courses.every((c) => c.changes.length === 1 && c.changes[0].kind === "ADDED")).toBe(true);
  });

  it("flags codes the student already has (not dropped ones) and unticks them", async () => {
    const user = await createTestUser("b@example.com");
    await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "cs 401" } });
    await db.course.create({ data: { userId: user.id, title: "Old Course", code: "CS305", status: "DROPPED" } });
    const existing = await existingCourseCodes(user.id);
    const rows = parseCourseList("CS401 Distributed Systems\nCS305 Databases").drafts.map((d) => toReviewRow(d, existing));
    expect(rows.map((r) => [r.code, r.include, r.duplicateOf])).toEqual([
      ["CS401", false, "Distributed Systems"],
      ["CS305", true, null],
    ]);
  });

  it("never uses another student's term or courses (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobsTerm = await db.term.create({ data: { userId: bob.id, name: "Bob's term", type: "SEMESTER", startDate: new Date("2026-09-01"), endDate: new Date("2027-01-31") } });
    await db.course.create({ data: { userId: bob.id, title: "Bob's course", code: "CS401" } });

    // Alice can't add courses into Bob's term; nothing is saved (all or nothing).
    expect(await createCourses(alice.id, [input("A", "CS100"), input("B", "CS101", bobsTerm.id)])).toEqual({ ok: false, reason: "term-not-found" });
    expect(await db.course.count({ where: { userId: alice.id } })).toBe(0);
    // Bob's CS401 doesn't count as a duplicate for Alice.
    expect((await existingCourseCodes(alice.id)).size).toBe(0);
  });
});
