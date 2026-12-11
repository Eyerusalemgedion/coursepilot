import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { ingestMessage } from "./service";
import { acceptSuggestion, dismissSuggestion } from "./suggestions";

const TZ = "Africa/Addis_Ababa"; // UTC+3
const today = new Date("2026-12-11T00:00:00Z");

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function studentWithCourse(email: string) {
  const user = await createTestUser(email);
  const course = await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
  return { user, course };
}

const paste = (userId: string, text: string) =>
  ingestMessage(userId, { kind: "MANUAL", externalId: null, sourceLabel: null, originalUrl: null, text, postedAt: null }, today);

describe("suggested actions", () => {
  it("proposes an assignment from an announcement, and creates nothing until accepted", async () => {
    const { user, course } = await studentWithCourse("a@example.com");
    await paste(user.id, "CS401 assignment 2\nSubmit by 15 December 2026, 11:59 PM.");
    const sg = await db.suggestedAction.findFirstOrThrow({ where: { userId: user.id } });
    expect(sg).toMatchObject({ kind: "ADD_ASSIGNMENT", status: "PROPOSED", proposedBy: "rules@1" });
    expect(sg.payload).toMatchObject({ date: "2026-12-15", time: "23:59", courseId: course.id });
    expect(await db.assignment.count()).toBe(0);

    const r = await acceptSuggestion(user.id, { id: sg.id, addAs: "ASSIGNMENT", title: "Assignment 2", courseId: course.id, date: "2026-12-15", time: "23:59" }, TZ);
    expect(r).toMatchObject({ ok: true, data: { type: "assignment" } });
    const a = await db.assignment.findFirstOrThrow({ where: { userId: user.id } });
    expect(a).toMatchObject({ title: "Assignment 2", courseId: course.id });
    // 23:59 in Addis Ababa is 20:59 UTC.
    expect(a.dueAt?.toISOString()).toBe("2026-12-15T20:59:00.000Z");
    expect(await db.suggestedAction.findUniqueOrThrow({ where: { id: sg.id } })).toMatchObject({ status: "ACCEPTED", resultType: "assignment", resultId: a.id });

    // Accepting twice does nothing more.
    expect((await acceptSuggestion(user.id, { id: sg.id, addAs: "ASSIGNMENT", title: "x", courseId: course.id, date: "2026-12-15", time: "23:59" }, TZ)).ok).toBe(false);
    expect(await db.assignment.count()).toBe(1);
  });

  it("requires a course for assignments and exams, and allows a to-do without one", async () => {
    const { user } = await studentWithCourse("a@example.com");
    await paste(user.id, "Midterm exam on 10 January 2027");
    const sg = await db.suggestedAction.findFirstOrThrow({ where: { userId: user.id } });
    expect(sg.kind).toBe("ADD_EXAM");
    const noCourse = await acceptSuggestion(user.id, { id: sg.id, addAs: "EXAM", title: "Midterm", courseId: "", date: "2027-01-10", time: "09:00" }, TZ);
    expect(noCourse).toMatchObject({ ok: false, fieldErrors: { courseId: expect.any(Array) } });
    expect(await acceptSuggestion(user.id, { id: sg.id, addAs: "TASK", title: "Midterm", courseId: "", date: "2027-01-10", time: "09:00" }, TZ)).toMatchObject({ ok: true, data: { type: "task" } });
    expect(await db.task.count({ where: { userId: user.id } })).toBe(1);
  });

  it("dismisses without creating anything", async () => {
    const { user } = await studentWithCourse("a@example.com");
    await paste(user.id, "Assignment due 20 December 2026");
    const sg = await db.suggestedAction.findFirstOrThrow({ where: { userId: user.id } });
    expect(await dismissSuggestion(user.id, sg.id)).toBe(true);
    expect(await dismissSuggestion(user.id, sg.id)).toBe(false);
    expect(await db.assignment.count()).toBe(0);
  });

  it("never lets one student accept or dismiss another's suggestion, or use another's course (cross-user)", async () => {
    const alice = await studentWithCourse("alice@example.com");
    const bob = await studentWithCourse("bob@example.com");
    await paste(bob.user.id, "CS401 assignment due 15 December 2026");
    const bobs = await db.suggestedAction.findFirstOrThrow({ where: { userId: bob.user.id } });

    expect((await acceptSuggestion(alice.user.id, { id: bobs.id, addAs: "TASK", title: "x", courseId: "", date: "2026-12-15", time: "10:00" }, TZ)).ok).toBe(false);
    expect(await dismissSuggestion(alice.user.id, bobs.id)).toBe(false);

    await paste(alice.user.id, "CS401 assignment due 15 December 2026");
    const alices = await db.suggestedAction.findFirstOrThrow({ where: { userId: alice.user.id } });
    const usingBobsCourse = await acceptSuggestion(alice.user.id, { id: alices.id, addAs: "ASSIGNMENT", title: "x", courseId: bob.course.id, date: "2026-12-15", time: "10:00" }, TZ);
    expect(usingBobsCourse.ok).toBe(false);

    expect(await db.assignment.count()).toBe(0);
    expect(await db.task.count()).toBe(0);
    expect((await db.suggestedAction.findUniqueOrThrow({ where: { id: bobs.id } })).status).toBe("PROPOSED");
  });
});
