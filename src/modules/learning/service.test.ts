import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { spaceColor, spaceIcon } from "@/lib/learning-spaces";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { GoalSchema, SpaceSchema } from "./schema";
import {
  addGoal,
  countArchivedSpaces,
  createSpace,
  dashboardSpaces,
  deleteGoal,
  deleteSpace,
  getSpace,
  listSpaces,
  setGoalStatus,
  setSpaceArchived,
  updateGoal,
  updateSpace,
} from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const space = (o: Record<string, string> = {}) => SpaceSchema.parse({ title: "Web Development", description: "", icon: "code", color: "cobalt", ...o });
const goal = (o: Record<string, string> = {}) => GoalSchema.parse({ title: "Build a portfolio site", targetDate: "", ...o });

async function ok<T extends { ok: boolean }>(p: Promise<T>) {
  const r = await p;
  if (!r.ok) throw new Error(`setup failed: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

describe("validation", () => {
  it("accepts only icons and colours from the fixed lists", () => {
    expect(SpaceSchema.safeParse({ title: "x", description: "", icon: "code", color: "teal" }).success).toBe(true);
    expect(SpaceSchema.safeParse({ title: "x", description: "", icon: "bg-red-500", color: "teal" }).success).toBe(false);
    expect(SpaceSchema.safeParse({ title: "x", description: "", icon: "code", color: "#ff00ff" }).success).toBe(false);
    expect(SpaceSchema.safeParse({ title: "   ", description: "", icon: "code", color: "teal" }).success).toBe(false);
    expect(GoalSchema.safeParse({ title: "Learn", targetDate: "2026-13-40" }).success).toBe(false);
  });

  it("falls back to defaults when the database holds an unknown name", () => {
    expect(spaceIcon("not-an-icon").name).toBe("book");
    expect(spaceColor("purple").name).toBe("cobalt");
  });
});

describe("Learning Spaces", () => {
  it("creates, lists, edits, archives and restores a space", async () => {
    const user = await createTestUser("a@example.com");
    const { id } = await ok(createSpace(user.id, space({ description: "HTML, CSS, React" })));
    expect((await listSpaces(user.id)).map((s) => s.title)).toEqual(["Web Development"]);

    await ok(updateSpace(user.id, id, space({ title: "Frontend", icon: "globe", color: "teal" })));
    expect(await getSpace(user.id, id)).toMatchObject({ title: "Frontend", icon: "globe", color: "teal", description: null });

    expect(await setSpaceArchived(user.id, id, true)).toBe(true);
    expect(await listSpaces(user.id)).toEqual([]);
    expect((await listSpaces(user.id, { archived: true })).map((s) => s.id)).toEqual([id]);
    expect(await countArchivedSpaces(user.id)).toBe(1);

    expect(await setSpaceArchived(user.id, id, false)).toBe(true);
    expect((await listSpaces(user.id)).map((s) => s.id)).toEqual([id]);
  });

  it("refuses a second space with the same name, ignoring case", async () => {
    const user = await createTestUser("a@example.com");
    const other = await createTestUser("b@example.com");
    const first = await ok(createSpace(user.id, space()));
    expect(await createSpace(user.id, space({ title: "web development" }))).toEqual({ ok: false, reason: "duplicate-title" });
    const second = await ok(createSpace(user.id, space({ title: "English" })));
    expect(await updateSpace(user.id, second.id, space({ title: "WEB DEVELOPMENT" }))).toEqual({ ok: false, reason: "duplicate-title" });
    // Renaming a space to its own name (different case) is fine.
    await ok(updateSpace(user.id, first.id, space({ title: "Web development" })));
    // Another student may use the same name.
    await ok(createSpace(other.id, space()));
  });

  it("deleting a space deletes its goals", async () => {
    const user = await createTestUser("a@example.com");
    const { id } = await ok(createSpace(user.id, space()));
    await ok(addGoal(user.id, id, goal()));
    expect(await deleteSpace(user.id, id)).toBe(true);
    expect(await db.learningGoal.count()).toBe(0);
  });
});

describe("goals", () => {
  it("orders open goals by target date, then done, then dropped, and counts progress", async () => {
    const user = await createTestUser("a@example.com");
    const { id } = await ok(createSpace(user.id, space()));
    const undated = await ok(addGoal(user.id, id, goal({ title: "Undated" })));
    const later = await ok(addGoal(user.id, id, goal({ title: "Later", targetDate: "2027-03-01" })));
    await ok(addGoal(user.id, id, goal({ title: "Sooner", targetDate: "2027-01-15" })));
    const dropped = await ok(addGoal(user.id, id, goal({ title: "Dropped" })));
    await ok(setGoalStatus(user.id, later.id, "DONE", new Date("2026-12-12T10:00:00Z")));
    await ok(setGoalStatus(user.id, dropped.id, "DROPPED"));

    const s = (await getSpace(user.id, id))!;
    expect(s.goals.map((g) => g.title)).toEqual(["Sooner", "Undated", "Later", "Dropped"]);
    expect(s.progress).toEqual({ done: 1, open: 2, total: 3 });
    expect(s.goals.find((g) => g.title === "Later")!.completedAt).toEqual(new Date("2026-12-12T10:00:00Z"));

    const [listed] = await listSpaces(user.id);
    expect(listed.nextGoal?.title).toBe("Sooner");

    // Marking done again keeps the first completion time; reopening clears it.
    await ok(setGoalStatus(user.id, later.id, "DONE", new Date("2026-12-20T10:00:00Z")));
    expect((await db.learningGoal.findUnique({ where: { id: later.id } }))!.completedAt).toEqual(new Date("2026-12-12T10:00:00Z"));
    await ok(setGoalStatus(user.id, later.id, "OPEN"));
    expect((await db.learningGoal.findUnique({ where: { id: later.id } }))!.completedAt).toBeNull();

    await ok(updateGoal(user.id, undated.id, goal({ title: "Now dated", targetDate: "2027-01-01" })));
    expect((await getSpace(user.id, id))!.goals[0].title).toBe("Now dated");
    await ok(deleteGoal(user.id, undated.id));
    expect((await getSpace(user.id, id))!.goals).toHaveLength(3);
  });

  it("the database refuses a done goal without a completion time", async () => {
    const user = await createTestUser("a@example.com");
    const { id } = await ok(createSpace(user.id, space()));
    const g = await ok(addGoal(user.id, id, goal()));
    await expect(db.learningGoal.update({ where: { id: g.id }, data: { status: "DONE" } })).rejects.toThrow();
  });
});

describe("authorization: one student can never see or change another's spaces or goals", () => {
  it("blocks every read and write across users", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const { id: spaceId } = await ok(createSpace(owner.id, space()));
    const { id: goalId } = await ok(addGoal(owner.id, spaceId, goal()));

    expect(await getSpace(intruder.id, spaceId)).toBeNull();
    expect(await listSpaces(intruder.id)).toEqual([]);
    expect((await dashboardSpaces(intruder.id)).total).toBe(0);
    expect(await updateSpace(intruder.id, spaceId, space({ title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await setSpaceArchived(intruder.id, spaceId, true)).toBe(false);
    expect(await deleteSpace(intruder.id, spaceId)).toBe(false);

    expect(await addGoal(intruder.id, spaceId, goal({ title: "Injected" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await updateGoal(intruder.id, goalId, goal({ title: "Hacked" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await setGoalStatus(intruder.id, goalId, "DONE")).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteGoal(intruder.id, goalId)).toEqual({ ok: false, reason: "not-found" });

    const s = (await getSpace(owner.id, spaceId))!;
    expect(s).toMatchObject({ title: "Web Development", archivedAt: null });
    expect(s.goals).toHaveLength(1);
    expect(s.goals[0]).toMatchObject({ title: "Build a portfolio site", status: "OPEN" });
  });
});
