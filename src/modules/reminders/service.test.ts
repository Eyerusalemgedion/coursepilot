import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { reminderSchema } from "./schema";
import {
  countDueReminders,
  createReminder,
  deleteReminder,
  dismissReminder,
  listDueReminders,
  listRemindersFor,
  listUpcomingReminders,
  snoozeReminder,
} from "./service";

const schema = reminderSchema("UTC");
const now = new Date("2026-12-11T12:00:00Z");
const input = (targetType: string, targetId: string, when = "1d", customAt = "") => schema.parse({ targetType, targetId, when, customAt });

async function seed(userId: string) {
  const course = await db.course.create({ data: { userId, title: "Networks" } });
  const assignment = await db.assignment.create({ data: { userId, courseId: course.id, title: "Lab 3", dueAt: new Date("2026-12-14T09:00:00Z") } });
  const exam = await db.assessment.create({ data: { userId, courseId: course.id, title: "Final", scheduledAt: new Date("2026-12-20T09:00:00Z") } });
  const undated = await db.task.create({ data: { userId, title: "Someday" } });
  return { course, assignment, exam, undated };
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("reminder service", () => {
  it("sets reminders relative to the item's date or at a chosen time", async () => {
    const user = await createTestUser("a@example.com");
    const { assignment, undated } = await seed(user.id);

    const r = await createReminder(user.id, input("assignment", assignment.id, "1d"), now);
    expect(r.ok).toBe(true);
    const [saved] = await listRemindersFor(user.id, "assignment", assignment.id);
    expect(saved.remindAt.toISOString()).toBe("2026-12-13T09:00:00.000Z");

    expect(await createReminder(user.id, input("task", undated.id, "1h"), now)).toEqual({ ok: false, reason: "no-date" });
    expect((await createReminder(user.id, input("task", undated.id, "custom", "2026-12-12T08:00"), now)).ok).toBe(true);
    expect(await createReminder(user.id, input("assignment", assignment.id, "1w"), now)).toEqual({ ok: false, reason: "in-past" });
  });

  it("moves reminders from upcoming to due, and supports dismiss and snooze", async () => {
    const user = await createTestUser("a@example.com");
    const { assignment, exam } = await seed(user.id);
    await createReminder(user.id, input("assignment", assignment.id, "1d"), now); // Dec 13 09:00
    await createReminder(user.id, input("assessment", exam.id, "1w"), now); // Dec 13 09:00

    expect(await countDueReminders(user.id, now)).toBe(0);
    expect((await listUpcomingReminders(user.id, now)).map((r) => r.kind).sort()).toEqual(["Assignment", "Exam or quiz"]);

    const later = new Date("2026-12-13T10:00:00Z");
    const due = await listDueReminders(user.id, later);
    expect(due).toHaveLength(2);
    expect(due.find((r) => r.kind === "Assignment")).toMatchObject({ title: "Lab 3", course: "Networks" });

    expect(await dismissReminder(user.id, due[0].id, later)).toBe(true);
    expect(await snoozeReminder(user.id, due[1].id, 60, later)).toBe(true);
    expect(await countDueReminders(user.id, later)).toBe(0);
    expect(await countDueReminders(user.id, new Date("2026-12-13T11:30:00Z"))).toBe(1);
  });

  it("deletes reminders with their item, and the database refuses a reminder without exactly one target", async () => {
    const user = await createTestUser("a@example.com");
    const { assignment, exam } = await seed(user.id);
    await createReminder(user.id, input("assignment", assignment.id), now);
    await db.assignment.delete({ where: { id: assignment.id } });
    expect(await db.reminder.count()).toBe(0);

    await expect(db.reminder.create({ data: { userId: user.id, remindAt: now } })).rejects.toThrow();
    await expect(
      db.reminder.create({ data: { userId: user.id, remindAt: now, assessmentId: exam.id, taskId: (await db.task.create({ data: { userId: user.id, title: "x" } })).id } }),
    ).rejects.toThrow();
  });

  it("never reads, sets on, changes or deletes another user's reminders (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobs = await seed(bob.id);
    const r = await createReminder(bob.id, input("assignment", bobs.assignment.id), now);
    if (!r.ok) throw new Error("setup failed");

    expect(await createReminder(alice.id, input("assignment", bobs.assignment.id), now)).toEqual({ ok: false, reason: "not-found" });
    expect(await createReminder(alice.id, input("assessment", bobs.exam.id), now)).toEqual({ ok: false, reason: "not-found" });
    const later = new Date("2026-12-30T00:00:00Z");
    expect(await listDueReminders(alice.id, later)).toEqual([]);
    expect(await countDueReminders(alice.id, later)).toBe(0);
    expect(await listRemindersFor(alice.id, "assignment", bobs.assignment.id)).toEqual([]);
    expect(await dismissReminder(alice.id, r.id)).toBe(false);
    expect(await snoozeReminder(alice.id, r.id, 60)).toBe(false);
    expect(await deleteReminder(alice.id, r.id)).toBe(false);
    expect(await countDueReminders(bob.id, later)).toBe(1);
  });
});

describe("reminder schema", () => {
  it("needs a time for custom reminders", () => {
    expect(schema.safeParse({ targetType: "task", targetId: "t", when: "custom", customAt: "" }).success).toBe(false);
    expect(schema.safeParse({ targetType: "other", targetId: "t", when: "1d", customAt: "" }).success).toBe(false);
  });
});
