import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { taskSchema } from "./schema";
import { createTask, deleteTask, getTask, listCompletedTasks, listOpenTasks, setTaskDone, updateTask } from "./service";

const schema = taskSchema("Africa/Addis_Ababa");
const input = (o: Record<string, string> = {}) =>
  schema.parse({ title: "Read chapter 4", notes: "", kind: "TASK", dueAt: "", durationMinutes: "", courseId: "", ...o });
async function made(p: ReturnType<typeof createTask>) {
  const r = await p;
  if (!r.ok) throw new Error("setup failed");
  return r.data.id;
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("task service", () => {
  it("lists open tasks soonest first, undated last, and moves completed ones out", async () => {
    const user = await createTestUser("a@example.com");
    await made(createTask(user.id, input({ title: "Later", dueAt: "2026-12-20T10:00" })));
    await made(createTask(user.id, input({ title: "Undated" })));
    const soon = await made(createTask(user.id, input({ title: "Soon", dueAt: "2026-12-12T10:00" })));

    expect((await listOpenTasks(user.id)).map((t) => t.title)).toEqual(["Soon", "Later", "Undated"]);
    expect(await setTaskDone(user.id, soon, true)).toBe(true);
    expect((await listOpenTasks(user.id)).map((t) => t.title)).toEqual(["Later", "Undated"]);
    expect((await listCompletedTasks(user.id)).map((t) => t.title)).toEqual(["Soon"]);
    expect(await setTaskDone(user.id, soon, false)).toBe(true);
    expect(await listCompletedTasks(user.id)).toEqual([]);
  });

  it("links a task to the user's own course; deleting the course keeps the task", async () => {
    const user = await createTestUser("a@example.com");
    const course = await db.course.create({ data: { userId: user.id, title: "Physics" } });
    const id = await made(createTask(user.id, input({ courseId: course.id })));
    expect((await getTask(user.id, id))?.course?.title).toBe("Physics");
    await db.course.delete({ where: { id: course.id } });
    expect((await getTask(user.id, id))?.courseId).toBeNull();
  });

  it("never reads, changes or deletes another user's task (cross-user authorization)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const bobCourse = await db.course.create({ data: { userId: bob.id, title: "Bob's course" } });
    const bobs = await made(createTask(bob.id, input()));

    expect(await createTask(alice.id, input({ courseId: bobCourse.id }))).toEqual({ ok: false, reason: "course-not-found" });
    expect(await listOpenTasks(alice.id)).toEqual([]);
    expect(await getTask(alice.id, bobs)).toBeNull();
    expect(await updateTask(alice.id, bobs, input({ title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await setTaskDone(alice.id, bobs, true)).toBe(false);
    expect(await deleteTask(alice.id, bobs)).toBe(false);
    expect(await getTask(bob.id, bobs)).toMatchObject({ title: "Read chapter 4", completedAt: null });
  });
});

describe("task schema", () => {
  it("requires a start time for sessions and events, and drops length for to-dos", () => {
    expect(schema.safeParse({ title: "Revise", notes: "", kind: "STUDY_SESSION", dueAt: "", durationMinutes: "60", courseId: "" }).success).toBe(false);
    expect(input({ durationMinutes: "30" }).durationMinutes).toBeNull();
    expect(input({ kind: "EVENT", dueAt: "2026-12-12T10:00", durationMinutes: "90" }).durationMinutes).toBe(90);
  });

  it("rejects a bad length", () => {
    for (const durationMinutes of ["0", "1.5", "2000", "abc"]) {
      expect(schema.safeParse({ title: "x", notes: "", kind: "EVENT", dueAt: "2026-12-12T10:00", durationMinutes, courseId: "" }).success).toBe(false);
    }
  });
});
