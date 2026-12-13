import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { goalDueLabel } from "@/lib/learning-spaces";
import { CourseSchema } from "@/modules/courses/schema";
import { createCourse } from "@/modules/courses/service";
import { ResourceFormSchema } from "@/modules/library/schema";
import { createResource } from "@/modules/library/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { goalsDueSoon, recentResources, topicsToReview } from "./dashboard";
import { GoalSchema, SpaceSchema, TopicSchema } from "./schema";
import { addGoal, createSpace, setGoalStatus, setSpaceArchived } from "./service";
import { addTopic, setUnderstanding } from "./topics";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const TODAY = new Date("2026-12-13T00:00:00Z");
const day = (offset: number) => new Date(TODAY.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

async function space(userId: string, title: string) {
  const r = await createSpace(userId, SpaceSchema.parse({ title, description: "", icon: "code", color: "cobalt" }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function goal(userId: string, spaceId: string, title: string, targetDate: string) {
  const r = await addGoal(userId, spaceId, GoalSchema.parse({ title, targetDate }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function topic(userId: string, scope: { kind: "space" | "course"; id: string }, name: string, parentId = "") {
  const r = await addTopic(userId, scope, TopicSchema.parse({ name, parentId }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}

describe("goalDueLabel", () => {
  it("counts calendar days", () => {
    expect(goalDueLabel(new Date(day(-2)), TODAY)).toBe("Overdue by 2 days");
    expect(goalDueLabel(new Date(day(-1)), TODAY)).toBe("Overdue by 1 day");
    expect(goalDueLabel(TODAY, TODAY)).toBe("Due today");
    expect(goalDueLabel(new Date(day(1)), TODAY)).toBe("Due tomorrow");
    expect(goalDueLabel(new Date(day(9)), TODAY)).toBe("Due in 9 days");
  });
});

describe("goals due soon (L6)", () => {
  it("lists open goals that are overdue or due within two weeks, soonest first", async () => {
    const user = await createTestUser("a@example.com");
    const web = await space(user.id, "Web");
    await goal(user.id, web, "Later", day(20));
    await goal(user.id, web, "Next week", day(7));
    await goal(user.id, web, "Overdue", day(-3));
    await goal(user.id, web, "No date", "");
    const done = await goal(user.id, web, "Done already", day(1));
    await setGoalStatus(user.id, done, "DONE");
    const old = await space(user.id, "Archived");
    await goal(user.id, old, "In an archived space", day(2));
    await setSpaceArchived(user.id, old, true);

    const r = await goalsDueSoon(user.id, TODAY);
    expect(r.goals.map((g) => g.title)).toEqual(["Overdue", "Next week"]);
    expect(r.total).toBe(2);
    expect(r.goals[0].learningSpace.title).toBe("Web");
    expect((await goalsDueSoon(user.id, TODAY, 1)).total).toBe(2);
  });

  it("never shows another student's goals (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    await goal(alice.id, await space(alice.id, "Alice"), "Alice's goal", day(1));
    expect(await goalsDueSoon(bob.id, TODAY)).toEqual({ goals: [], total: 0 });
  });
});

describe("topics that need review (L6)", () => {
  it("lists only what the student marked, from spaces and courses, with where it lives", async () => {
    const user = await createTestUser("t@example.com");
    const web = await space(user.id, "Web");
    const course = await createCourse(user.id, CourseSchema.parse({ title: "Algorithms", code: "CS301", description: "", credits: "", status: "ACTIVE", termId: "" }));
    if (!course.ok) throw new Error("setup");
    const grid = await topic(user.id, { kind: "space", id: web }, "CSS");
    const areas = await topic(user.id, { kind: "space", id: web }, "Grid areas", grid);
    const heaps = await topic(user.id, { kind: "course", id: course.id }, "Heaps");
    await topic(user.id, { kind: "course", id: course.id }, "Sorting");
    await setUnderstanding(user.id, areas, "NEEDS_REVIEW", new Date("2026-12-10T10:00:00Z"));
    await setUnderstanding(user.id, heaps, "NEEDS_REVIEW", new Date("2026-12-12T10:00:00Z"));
    await setUnderstanding(user.id, grid, "PRACTICED");

    const r = await topicsToReview(user.id);
    expect(r.total).toBe(2);
    expect(r.topics.map((t) => t.name)).toEqual(["Heaps", "Grid areas"]);
    expect(r.topics[0].course).toMatchObject({ code: "CS301" });
    expect(r.topics[1]).toMatchObject({ parent: { name: "CSS" }, learningSpace: { title: "Web" } });
    expect(r.counts).toEqual({ NEEDS_REVIEW: 2, PRACTICED: 1, ENCOUNTERED: 1 });

    // A space that is archived drops out of the card.
    await setSpaceArchived(user.id, web, true);
    expect((await topicsToReview(user.id)).topics.map((t) => t.name)).toEqual(["Heaps"]);
  });

  it("never shows another student's topics (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const t = await topic(alice.id, { kind: "space", id: await space(alice.id, "Alice") }, "Secret");
    await setUnderstanding(alice.id, t, "NEEDS_REVIEW");
    expect(await topicsToReview(bob.id)).toEqual({ topics: [], total: 0, counts: {} });
  });
});

describe("recent resources (L6)", () => {
  it("lists the newest entries first, only the student's own", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    for (const title of ["First", "Second", "Third"]) {
      await createResource(alice.id, ResourceFormSchema.parse({ type: "OTHER", title, url: "", author: "", description: "" }));
    }
    const r = await recentResources(alice.id, 2);
    expect(r.total).toBe(3);
    expect(r.resources.map((x) => x.title)).toEqual(["Third", "Second"]);
    expect(await recentResources(bob.id)).toEqual({ resources: [], total: 0 });
  });
});
