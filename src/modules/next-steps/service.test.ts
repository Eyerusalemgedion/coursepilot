import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getNextSteps } from "./service";

// A6 (ADR-047): Next steps read only the signed-in student's own records.
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const tz = "Africa/Addis_Ababa";
const now = new Date("2026-12-16T09:00:00Z");

async function studentWithRecords(email: string, title: string) {
  const user = await createTestUser(email);
  const course = await db.course.create({ data: { userId: user.id, title: `${title} course` } });
  await db.assignment.create({ data: { userId: user.id, courseId: course.id, title: `${title} lab`, dueAt: new Date("2026-12-18T09:00:00Z") } });
  const space = await db.learningSpace.create({ data: { userId: user.id, title: `${title} space`, icon: "book", color: "teal" } });
  await db.topic.create({ data: { userId: user.id, learningSpaceId: space.id, name: `${title} topic`, understanding: "NEEDS_REVIEW", understandingUpdatedAt: new Date("2026-12-01T09:00:00Z") } });
  await db.learningActivity.create({ data: { userId: user.id, type: "STUDIED", title: `${title} entry`, confusedBy: `${title} question`, occurredAt: new Date("2026-12-15T09:00:00Z") } });
  return user;
}

describe("getNextSteps", () => {
  it("builds steps from the student's own records only", async () => {
    const a = await studentWithRecords("a@example.com", "Alpha");
    const b = await studentWithRecords("b@example.com", "Beta");
    const steps = await getNextSteps(a.id, tz, now);
    expect(steps.map((s) => s.title)).toEqual(["Finish Alpha lab", "Practise Alpha topic", "Clear up: Alpha question"]);
    expect(JSON.stringify(steps)).not.toContain("Beta");
    expect(JSON.stringify(await getNextSteps(b.id, tz, now))).not.toContain("Alpha");
  });

  it("leaves out submitted work, dropped courses and resolved questions", async () => {
    const user = await createTestUser("a@example.com");
    const course = await db.course.create({ data: { userId: user.id, title: "Old", status: "DROPPED" } });
    const live = await db.course.create({ data: { userId: user.id, title: "Live" } });
    await db.assignment.create({ data: { userId: user.id, courseId: course.id, title: "Dropped lab", dueAt: new Date("2026-12-17T09:00:00Z") } });
    await db.assignment.create({ data: { userId: user.id, courseId: live.id, title: "Done lab", status: "SUBMITTED", dueAt: new Date("2026-12-17T09:00:00Z") } });
    await db.learningActivity.create({ data: { userId: user.id, type: "STUDIED", title: "Solved", confusedBy: "x", questionResolvedAt: now, occurredAt: now } });
    expect(await getNextSteps(user.id, tz, now)).toEqual([]);
  });
});
