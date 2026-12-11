import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { assessmentSchema, ResultSchema } from "./schema";
import {
  createAssessment,
  deleteAssessment,
  deleteResult,
  getAssessment,
  listUpcomingAssessments,
  saveResult,
  updateAssessment,
} from "./service";

const TZ = "Africa/Addis_Ababa";
const schema = assessmentSchema(TZ);
const input = (courseId: string, overrides: Record<string, string> = {}) =>
  schema.parse({ courseId, title: "Midterm", kind: "EXAM", scheduledAt: "", location: "", weight: "", ...overrides });
const result = (assessmentId: string, overrides: Record<string, string> = {}) =>
  ResultSchema.parse({ assessmentId, score: "42", maxScore: "50", grade: "", feedback: "", ...overrides });

async function makeCourse(userId: string, status: "ACTIVE" | "DROPPED" = "ACTIVE") {
  return db.course.create({ data: { userId, title: status === "ACTIVE" ? "Algorithms" : "Dropped", status } });
}
async function made(p: ReturnType<typeof createAssessment>) {
  const r = await p;
  if (!r.ok) throw new Error("setup failed");
  return r.data.id;
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("assessment service", () => {
  it("stores the date as UTC from local time and returns plain numbers", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const id = await made(createAssessment(user.id, input(course.id, { scheduledAt: "2026-12-15T09:00", weight: "30", location: "Hall B" })));
    await saveResult(user.id, result(id));

    const a = await getAssessment(user.id, id);
    expect(a?.scheduledAt?.toISOString()).toBe("2026-12-15T06:00:00.000Z");
    expect(a?.weight).toBe(30);
    expect(a?.result).toMatchObject({ score: 42, maxScore: 50, origin: "USER" });
  });

  it("lists upcoming unmarked assessments, soonest first", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const dropped = await makeCourse(user.id, "DROPPED");
    const now = new Date("2026-12-11T12:00:00Z");
    await made(createAssessment(user.id, input(course.id, { title: "Final", scheduledAt: "2027-01-20T09:00" })));
    await made(createAssessment(user.id, input(course.id, { title: "Quiz", scheduledAt: "2026-12-14T09:00" })));
    await made(createAssessment(user.id, input(course.id, { title: "Past", scheduledAt: "2026-12-01T09:00" })));
    await made(createAssessment(user.id, input(course.id, { title: "Undated" })));
    await made(createAssessment(user.id, input(dropped.id, { title: "Dropped course", scheduledAt: "2026-12-20T09:00" })));
    const marked = await made(createAssessment(user.id, input(course.id, { title: "Already marked", scheduledAt: "2026-12-12T09:00" })));
    await saveResult(user.id, result(marked));

    const upcoming = await listUpcomingAssessments(user.id, { now });
    expect(upcoming.map((a) => a.title)).toEqual(["Quiz", "Final"]);
    expect(await listUpcomingAssessments(user.id, { now, limit: 1 })).toHaveLength(1);
  });

  it("updates a result in place and deletes it", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const id = await made(createAssessment(user.id, input(course.id)));
    expect(await saveResult(user.id, result(id))).toBe(true);
    expect(await saveResult(user.id, result(id, { score: "48", grade: "A" }))).toBe(true);
    expect(await db.assessmentResult.count()).toBe(1);
    expect((await getAssessment(user.id, id))?.result).toMatchObject({ score: 48, grade: "A" });

    expect(await deleteResult(user.id, id)).toBe(true);
    expect((await getAssessment(user.id, id))?.result).toBeNull();
  });

  it("deleting an assessment deletes its result", async () => {
    const user = await createTestUser("a@example.com");
    const course = await makeCourse(user.id);
    const id = await made(createAssessment(user.id, input(course.id)));
    await saveResult(user.id, result(id));
    expect(await deleteAssessment(user.id, id)).toBe(true);
    expect(await db.assessmentResult.count()).toBe(0);
  });

  it("never reads or changes another user's assessments or results (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const aliceCourse = await makeCourse(alice.id);
    const bobCourse = await makeCourse(bob.id);
    const bobs = await made(createAssessment(bob.id, input(bobCourse.id, { scheduledAt: "2030-01-01T09:00" })));
    await saveResult(bob.id, result(bobs));

    expect(await createAssessment(alice.id, input(bobCourse.id))).toEqual({ ok: false, reason: "course-not-found" });
    expect(await getAssessment(alice.id, bobs)).toBeNull();
    expect(await listUpcomingAssessments(alice.id, { now: new Date("2026-01-01") })).toEqual([]);
    expect(await updateAssessment(alice.id, bobs, input(aliceCourse.id, { title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await saveResult(alice.id, result(bobs, { score: "0" }))).toBe(false);
    expect(await deleteResult(alice.id, bobs)).toBe(false);
    expect(await deleteAssessment(alice.id, bobs)).toBe(false);

    const unchanged = await getAssessment(bob.id, bobs);
    expect(unchanged).toMatchObject({ title: "Midterm", courseId: bobCourse.id });
    expect(unchanged?.result).toMatchObject({ score: 42 });
  });
});

describe("result schema", () => {
  it("needs a score with what it is out of, or a grade", () => {
    const bad = (o: Record<string, string>) =>
      ResultSchema.safeParse({ assessmentId: "a1", score: "", maxScore: "", grade: "", feedback: "", ...o });
    expect(bad({}).success).toBe(false);
    expect(bad({ score: "40" }).error?.issues[0].path).toEqual(["maxScore"]);
    expect(bad({ maxScore: "0", score: "0" }).success).toBe(false);
    expect(bad({ grade: "Pass" }).success).toBe(true);
    expect(bad({ score: "40", maxScore: "50" }).success).toBe(true);
  });
});
