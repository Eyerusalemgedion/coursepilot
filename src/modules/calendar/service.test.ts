import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { getCalendarItems } from "./service";

const TZ = "Africa/Addis_Ababa"; // UTC+3
const december = { from: new Date("2026-11-30T21:00:00Z"), to: new Date("2026-12-31T21:00:00Z") };

async function seed(userId: string) {
  const course = await db.course.create({ data: { userId, title: "Algorithms", code: "CS301" } });
  await db.term.create({ data: { userId, name: "Fall", startDate: new Date("2026-09-01"), endDate: new Date("2026-12-20") } });
  await db.assignment.create({ data: { userId, courseId: course.id, title: "Lab 5", dueAt: new Date("2026-12-05T20:59:00Z") } });
  // 22:30 UTC on Dec 31 is Jan 1 local time, so it belongs to January.
  await db.assignment.create({ data: { userId, courseId: course.id, title: "New year lab", dueAt: new Date("2026-12-31T22:30:00Z") } });
  await db.assessment.create({ data: { userId, courseId: course.id, title: "Final", scheduledAt: new Date("2026-12-15T06:00:00Z") } });
  await db.task.create({ data: { userId, title: "Revise graphs", dueAt: new Date("2026-12-14T15:00:00Z"), completedAt: new Date() } });
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("calendar service", () => {
  it("merges assignments, exams, tasks and term dates for the month, by local day", async () => {
    const user = await createTestUser("a@example.com");
    await seed(user.id);
    const items = await getCalendarItems(user.id, december, TZ);
    expect(items.map((i) => [i.day, i.type, i.title])).toEqual([
      ["2026-12-05", "assignment", "Lab 5"],
      ["2026-12-14", "task", "Revise graphs"],
      ["2026-12-15", "assessment", "Final"],
      ["2026-12-20", "term", "Fall ends"],
    ]);
    expect(items[0]).toMatchObject({ course: "CS301", done: false });
    expect(items[1].done).toBe(true);
  });

  it("only shows the signed-in user's items (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    await seed(bob.id);
    expect(await getCalendarItems(alice.id, december, TZ)).toEqual([]);
  });
});
