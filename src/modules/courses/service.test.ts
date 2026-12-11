import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { CourseSchema } from "./schema";
import {
  createCourse,
  deleteCourse,
  dropCourse,
  getCourse,
  getDropImpact,
  listCourseHistory,
  listCourseProgress,
  listCourses,
  readdCourse,
  updateCourse,
} from "./service";
import { listPendingAssignments } from "@/modules/assignments/service";
import { listOpenTasks } from "@/modules/tasks/service";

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
    expect(await deleteCourse(alice.id, created.id, "Data Structures")).toEqual({ ok: false, reason: "not-found" });
    expect(await dropCourse(alice.id, created.id, { on: d("2026-10-01"), note: null })).toEqual({ ok: false, reason: "not-found" });
    expect(await readdCourse(alice.id, created.id, { on: d("2026-10-01"), note: null })).toEqual({ ok: false, reason: "not-found" });
    expect(await getDropImpact(alice.id, created.id)).toBeNull();
    expect(await listCourseHistory(alice.id)).toEqual([]);
    expect((await getCourse(bob.id, created.id))?.title).toBe("Data Structures");
    expect((await getCourse(bob.id, created.id))?.status).toBe("ACTIVE");
    expect(await db.courseChange.count({ where: { courseId: created.id } })).toBe(1);
  });

  it("deleting a course deletes its assignments", async () => {
    const user = await createTestUser("a@example.com");
    const created = await createCourse(user.id, input());
    if (!created.ok) throw new Error("setup failed");
    await db.assignment.create({ data: { userId: user.id, courseId: created.id, title: "HW1" } });

    expect(await deleteCourse(user.id, created.id, "  data structures ")).toEqual({ ok: true });
    expect(await db.assignment.count({ where: { userId: user.id } })).toBe(0);
    expect(await db.courseChange.count({ where: { userId: user.id } })).toBe(0);
  });

  it("only deletes after the course title is typed", async () => {
    const user = await createTestUser("a@example.com");
    const created = await createCourse(user.id, input());
    if (!created.ok) throw new Error("setup failed");
    expect(await deleteCourse(user.id, created.id, "")).toEqual({ ok: false, reason: "confirmation-mismatch" });
    expect(await deleteCourse(user.id, created.id, "Data")).toEqual({ ok: false, reason: "confirmation-mismatch" });
    expect(await getCourse(user.id, created.id)).not.toBeNull();
  });
});

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("course history (ADR-029)", () => {
  it("records when a course was added, using the date given or the student's today", async () => {
    const user = await createTestUser("a@example.com");
    await db.profile.create({ data: { userId: user.id, timezone: "Africa/Addis_Ababa" } });
    const a = await createCourse(user.id, input(), { addedOn: d("2026-09-08") });
    // 22:30 UTC on 1 Oct is 2 Oct in Addis Ababa.
    const b = await createCourse(user.id, input({ title: "Compilers" }), { now: new Date("2026-10-01T22:30:00Z") });
    if (!a.ok || !b.ok) throw new Error("setup failed");
    expect((await getCourse(user.id, a.id))!.changes).toEqual([expect.objectContaining({ kind: "ADDED", effectiveOn: d("2026-09-08") })]);
    expect((await getCourse(user.id, b.id))!.changes).toEqual([expect.objectContaining({ kind: "ADDED", effectiveOn: d("2026-10-02") })]);
  });

  it("logs code, term and status edits with old and new values", async () => {
    const user = await createTestUser("a@example.com");
    const term = await makeTerm(user.id);
    const created = await createCourse(user.id, input());
    if (!created.ok) throw new Error("setup failed");
    await updateCourse(user.id, created.id, input({ code: "CS2011", termId: term.id }));
    await updateCourse(user.id, created.id, input({ code: "CS2011", termId: term.id })); // no change, no entry
    await updateCourse(user.id, created.id, input({ code: "CS2011", termId: term.id, status: "COMPLETED" }));
    const kinds = (await getCourse(user.id, created.id))!.changes.map((c) => [c.kind, c.details]);
    expect(kinds).toEqual(
      expect.arrayContaining([
        ["ADDED", null],
        ["DETAILS_CHANGED", { code: ["CS201", "CS2011"], term: [null, "Fall 2026"] }],
        ["COMPLETED", null],
      ]),
    );
    expect(kinds).toHaveLength(3);
  });

  it("dropping keeps every record, hides open items from upcoming lists and dismisses reminders", async () => {
    const user = await createTestUser("a@example.com");
    const created = await createCourse(user.id, input());
    if (!created.ok) throw new Error("setup failed");
    const courseId = created.id;
    const open = await db.assignment.create({ data: { userId: user.id, courseId, title: "HW1", dueAt: new Date("2026-12-20T09:00:00Z") } });
    await db.assignment.create({ data: { userId: user.id, courseId, title: "HW0", status: "SUBMITTED" } });
    const exam = await db.assessment.create({ data: { userId: user.id, courseId, title: "Midterm" } });
    await db.assessmentResult.create({ data: { userId: user.id, assessmentId: exam.id, score: 18, maxScore: 20 } });
    await db.task.create({ data: { userId: user.id, courseId, title: "Revise" } });
    await db.task.create({ data: { userId: user.id, title: "Unrelated" } });
    await db.reminder.create({ data: { userId: user.id, assignmentId: open.id, remindAt: new Date("2026-12-19T09:00:00Z") } });

    expect(await getDropImpact(user.id, courseId)).toEqual({ openAssignments: 1, assessments: 0, openTasks: 1, reminders: 1 });
    const result = await dropCourse(user.id, courseId, { on: d("2026-10-03"), note: "Too many credits" }, new Date("2026-10-03T10:00:00Z"));
    expect(result).toEqual({ ok: true, remindersDismissed: 1 });

    expect(await db.assignment.count({ where: { courseId } })).toBe(2);
    expect(await db.assessmentResult.count({ where: { assessmentId: exam.id } })).toBe(1);
    expect(await db.reminder.count({ where: { userId: user.id, dismissedAt: null } })).toBe(0);
    expect(await listPendingAssignments(user.id)).toEqual([]);
    expect((await listOpenTasks(user.id, { excludeDroppedCourses: true })).map((t) => t.title)).toEqual(["Unrelated"]);
    expect((await listOpenTasks(user.id)).map((t) => t.title).sort()).toEqual(["Revise", "Unrelated"]);

    const course = await getCourse(user.id, courseId);
    expect(course!.status).toBe("DROPPED");
    expect(course!.changes.find((c) => c.kind === "DROPPED")).toMatchObject({ kind: "DROPPED", effectiveOn: d("2026-10-03"), fromStatus: "ACTIVE", note: "Too many credits" });
    expect(await dropCourse(user.id, courseId, { on: d("2026-10-04"), note: null })).toEqual({ ok: false, reason: "wrong-status" });

    expect(await readdCourse(user.id, courseId, { on: d("2026-10-10"), note: null })).toEqual({ ok: true, remindersDismissed: 0 });
    expect((await getCourse(user.id, courseId))!.status).toBe("ACTIVE");
    expect((await listPendingAssignments(user.id)).map((a) => a.title)).toEqual(["HW1"]);
    expect(await readdCourse(user.id, courseId, { on: d("2026-10-11"), note: null })).toEqual({ ok: false, reason: "wrong-status" });
  });

  it("groups the history by term, newest term first, courses without a term last", async () => {
    const user = await createTestUser("a@example.com");
    const fall = await makeTerm(user.id);
    const spring = await db.term.create({ data: { userId: user.id, name: "Spring 2027", startDate: d("2027-02-01"), endDate: d("2027-06-01") } });
    await createCourse(user.id, input({ title: "A", termId: fall.id }));
    await createCourse(user.id, input({ title: "B", termId: spring.id }));
    await createCourse(user.id, input({ title: "C" }));
    expect((await listCourseHistory(user.id)).map((g) => [g.termName, g.courses.map((c) => c.title)])).toEqual([
      ["Spring 2027", ["B"]],
      ["Fall 2026", ["A"]],
      ["No term", ["C"]],
    ]);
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
