import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { assignmentSchema } from "./schema";
import {
  createAssignment,
  deleteAssignment,
  getAssignment,
  listPendingAssignments,
  setAssignmentStatus,
  updateAssignment,
} from "./service";

const TZ = "Africa/Addis_Ababa";
const schema = assignmentSchema(TZ);
const input = (courseId: string, overrides: Record<string, string> = {}) =>
  schema.parse({ courseId, title: "Problem set 1", description: "", dueAt: "", status: "NOT_STARTED", weight: "", ...overrides });

async function makeCourse(userId: string, overrides: { status?: "ACTIVE" | "DROPPED"; title?: string } = {}) {
  return db.course.create({ data: { userId, title: overrides.title ?? "Algorithms", status: overrides.status ?? "ACTIVE" } });
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("assignment service", () => {
  it("stores the due date as UTC from the user's local time", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const result = await createAssignment(user.id, input(course.id, { dueAt: "2026-09-01T23:59", weight: "12.5" }));
    if (!result.ok) throw new Error("create failed");

    const saved = await getAssignment(user.id, result.data.id);
    expect(saved?.dueAt?.toISOString()).toBe("2026-09-01T20:59:00.000Z");
    expect(saved?.weight).toBe(12.5);
    expect(saved?.course.title).toBe("Algorithms");
  });

  it("lists pending work soonest first, undated last, skipping submitted work and dropped courses", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const dropped = await makeCourse(user.id, { status: "DROPPED", title: "Dropped" });
    await createAssignment(user.id, input(course.id, { title: "Later", dueAt: "2026-10-01T10:00" }));
    await createAssignment(user.id, input(course.id, { title: "No date" }));
    await createAssignment(user.id, input(course.id, { title: "Sooner", dueAt: "2026-09-05T10:00" }));
    await createAssignment(user.id, input(course.id, { title: "Done", dueAt: "2026-09-02T10:00", status: "SUBMITTED" }));
    await createAssignment(user.id, input(dropped.id, { title: "From dropped", dueAt: "2026-09-01T10:00" }));

    const pending = await listPendingAssignments(user.id);
    expect(pending.map((a) => a.title)).toEqual(["Sooner", "Later", "No date"]);
    expect(await listPendingAssignments(user.id, { limit: 1 })).toHaveLength(1);
  });

  it("refuses to attach an assignment to another user's course", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const aliceCourse = await makeCourse(alice.id);
    const bobCourse = await makeCourse(bob.id);

    expect(await createAssignment(alice.id, input(bobCourse.id))).toEqual({ ok: false, reason: "course-not-found" });

    const mine = await createAssignment(alice.id, input(aliceCourse.id));
    if (!mine.ok) throw new Error("setup failed");
    expect(await updateAssignment(alice.id, mine.data.id, input(bobCourse.id))).toEqual({ ok: false, reason: "course-not-found" });
  });

  it("never reads, changes or deletes another user's assignment (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const aliceCourse = await makeCourse(alice.id);
    const bobCourse = await makeCourse(bob.id);
    const bobs = await createAssignment(bob.id, input(bobCourse.id));
    if (!bobs.ok) throw new Error("setup failed");

    expect(await listPendingAssignments(alice.id)).toEqual([]);
    expect(await getAssignment(alice.id, bobs.data.id)).toBeNull();
    expect(await updateAssignment(alice.id, bobs.data.id, input(aliceCourse.id, { title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await setAssignmentStatus(alice.id, bobs.data.id, "SUBMITTED")).toBe(false);
    expect(await deleteAssignment(alice.id, bobs.data.id)).toBe(false);

    const unchanged = await getAssignment(bob.id, bobs.data.id);
    expect(unchanged).toMatchObject({ title: "Problem set 1", status: "NOT_STARTED", courseId: bobCourse.id });
  });

  it("updates status and deletes the owner's assignment", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const created = await createAssignment(user.id, input(course.id));
    if (!created.ok) throw new Error("setup failed");

    expect(await setAssignmentStatus(user.id, created.data.id, "SUBMITTED")).toBe(true);
    expect(await listPendingAssignments(user.id)).toEqual([]);
    expect(await deleteAssignment(user.id, created.data.id)).toBe(true);
    expect(await getAssignment(user.id, created.data.id)).toBeNull();
  });
});

describe("assignment schema", () => {
  it("rejects an invalid due date, weight over 100 and a missing title", () => {
    const result = schema.safeParse({ courseId: "c1", title: "", description: "", dueAt: "2026-09-31T10:00", status: "NOT_STARTED", weight: "150" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["title", "dueAt", "weight"]));
  });
});
