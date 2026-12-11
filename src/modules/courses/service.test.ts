import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { CourseSchema } from "./schema";
import { createCourse, deleteCourse, getCourse, listCourseProgress, listCourses, updateCourse } from "./service";

const base = { title: "Data Structures", code: "CS201", description: "", credits: "3.5", status: "ACTIVE", termId: "" };
const input = (overrides: Partial<typeof base> = {}) => CourseSchema.parse({ ...base, ...overrides });

async function makeTerm(userId: string) {
  return db.term.create({
    data: { userId, name: "Fall 2026", startDate: new Date("2026-09-01"), endDate: new Date("2026-12-20") },
  });
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("course service", () => {
  it("creates a course in the user's term and returns credits as a number", async () => {
    const user = await createTestUser("a@example.com");
    const term = await makeTerm(user.id);
    const result = await createCourse(user.id, input({ termId: term.id }));
    expect(result.ok).toBe(true);

    const [course] = await listCourses(user.id);
    expect(course.title).toBe("Data Structures");
    expect(course.credits).toBe(3.5);
    expect(course.term?.name).toBe("Fall 2026");
    expect(course._count.assignments).toBe(0);
  });

  it("filters by status", async () => {
    const user = await createTestUser("a@example.com");
    await createCourse(user.id, input({ title: "Now" }));
    await createCourse(user.id, input({ title: "Later", status: "PLANNED" }));
    expect((await listCourses(user.id, { status: "ACTIVE" })).map((c) => c.title)).toEqual(["Now"]);
  });

  it("refuses to link a course to another user's term", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobTerm = await makeTerm(bob.id);

    expect(await createCourse(alice.id, input({ termId: bobTerm.id }))).toEqual({ ok: false, reason: "term-not-found" });

    const created = await createCourse(alice.id, input());
    if (!created.ok) throw new Error("setup failed");
    expect(await updateCourse(alice.id, created.id, input({ termId: bobTerm.id }))).toEqual({ ok: false, reason: "term-not-found" });
  });

  it("never reads, updates or deletes another user's course (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const created = await createCourse(bob.id, input());
    if (!created.ok) throw new Error("setup failed");

    expect(await listCourses(alice.id)).toEqual([]);
    expect(await getCourse(alice.id, created.id)).toBeNull();
    expect(await updateCourse(alice.id, created.id, input({ title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteCourse(alice.id, created.id)).toBe(false);
    expect((await getCourse(bob.id, created.id))?.title).toBe("Data Structures");
  });

  it("deleting a course deletes its assignments", async () => {
    const user = await createTestUser("a@example.com");
    const created = await createCourse(user.id, input());
    if (!created.ok) throw new Error("setup failed");
    await db.assignment.create({ data: { userId: user.id, courseId: created.id, title: "HW1" } });

    expect(await deleteCourse(user.id, created.id)).toBe(true);
    expect(await db.assignment.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("course progress", () => {
  it("counts submitted assignments and returns grade inputs for active courses only", async () => {
    const user = await createTestUser("a@example.com");
    const other = await createTestUser("b@example.com");
    const created = await createCourse(user.id, input());
    await createCourse(user.id, input({ title: "Old", status: "COMPLETED" }));
    await createCourse(other.id, input({ title: "Not mine" }));
    if (!created.ok) throw new Error("setup failed");
    const courseId = created.id;
    await db.assignment.createMany({
      data: [
        { userId: user.id, courseId, title: "A", status: "SUBMITTED" },
        { userId: user.id, courseId, title: "B" },
      ],
    });
    const exam = await db.assessment.create({ data: { userId: user.id, courseId, title: "Quiz", weight: 10 } });
    await db.assessmentResult.create({ data: { userId: user.id, assessmentId: exam.id, score: 9, maxScore: 10 } });

    const progress = await listCourseProgress(user.id);
    expect(progress).toEqual([
      {
        id: courseId,
        title: "Data Structures",
        code: "CS201",
        assignmentsTotal: 2,
        assignmentsSubmitted: 1,
        gradeItems: [{ weight: 10, score: 9, maxScore: 10 }],
      },
    ]);
  });
});

describe("course schema", () => {
  it("turns empty optional fields into null", () => {
    const parsed = input({ code: " ", credits: "", termId: "" });
    expect(parsed).toMatchObject({ code: null, credits: null, termId: null, description: null });
  });

  it("rejects bad credits and a missing title", () => {
    for (const credits of ["-1", "abc", "1.234", "101"]) {
      expect(CourseSchema.safeParse({ ...base, credits }).success).toBe(false);
    }
    expect(CourseSchema.safeParse({ ...base, title: "" }).success).toBe(false);
  });
});
