import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { SpaceSchema, TopicSchema, UnderstandingSchema } from "./schema";
import { createSpace, deleteSpace, listSpaces } from "./service";
import { addTopic, deleteTopic, listTopics, listUnderstandingChanges, renameTopic, setUnderstanding, understandingCounts } from "./topics";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const sp = (id: string) => ({ kind: "space" as const, id });
const topic = (name: string, parentId = "") => TopicSchema.parse({ name, parentId });

async function newSpace(userId: string, title = "Web Development") {
  const r = await createSpace(userId, SpaceSchema.parse({ title, description: "", icon: "code", color: "cobalt" }));
  if (!r.ok) throw new Error("setup failed");
  return r.id;
}
async function ok<T extends { ok: boolean }>(p: Promise<T>) {
  const r = await p;
  if (!r.ok) throw new Error(`setup failed: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

describe("topics", () => {
  it("builds a one-level outline, oldest first, starting at Encountered", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const css = await ok(addTopic(user.id, sp(spaceId), topic("CSS")));
    await ok(addTopic(user.id, sp(spaceId), topic("JavaScript")));
    await ok(addTopic(user.id, sp(spaceId), topic("Grid", css.id)));
    await ok(addTopic(user.id, sp(spaceId), topic("Flexbox", css.id)));

    const outline = await listTopics(user.id, sp(spaceId));
    expect(outline.map((t) => [t.name, t.children.map((c) => c.name)])).toEqual([
      ["CSS", ["Grid", "Flexbox"]],
      ["JavaScript", []],
    ]);
    expect(outline[0].understanding).toBe("ENCOUNTERED");
    expect((await listSpaces(user.id))[0]).toMatchObject({ topicCount: 4, needsReview: 0 });
  });

  it("allows only one level of subtopics", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const css = await ok(addTopic(user.id, sp(spaceId), topic("CSS")));
    const grid = await ok(addTopic(user.id, sp(spaceId), topic("Grid", css.id)));
    expect(await addTopic(user.id, sp(spaceId), topic("Grid areas", grid.id))).toEqual({ ok: false, reason: "parent-not-found" });
  });

  it("refuses duplicate names under the same parent, ignoring case, but allows them elsewhere", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const other = await newSpace(user.id, "English");
    const css = await ok(addTopic(user.id, sp(spaceId), topic("CSS")));
    expect(await addTopic(user.id, sp(spaceId), topic("css"))).toEqual({ ok: false, reason: "duplicate-name" });
    await ok(addTopic(user.id, sp(spaceId), topic("Basics", css.id)));
    expect(await addTopic(user.id, sp(spaceId), topic("BASICS", css.id))).toEqual({ ok: false, reason: "duplicate-name" });
    // Same name at another level or in another space is fine.
    await ok(addTopic(user.id, sp(spaceId), topic("Basics")));
    await ok(addTopic(user.id, sp(other), topic("CSS")));
    const js = await ok(addTopic(user.id, sp(spaceId), topic("JavaScript")));
    expect(await renameTopic(user.id, js.id, "Css")).toEqual({ ok: false, reason: "duplicate-name" });
    await ok(renameTopic(user.id, js.id, "TypeScript"));
    // The database index is the backstop even if the service check is bypassed.
    await expect(db.topic.create({ data: { userId: user.id, learningSpaceId: spaceId, name: " CSS " } })).rejects.toThrow();
  });

  it("changes understanding only when the student sets it, and counts levels", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const t = await ok(addTopic(user.id, sp(spaceId), topic("Grid")));
    const at = new Date("2026-12-12T10:00:00Z");
    await ok(setUnderstanding(user.id, t.id, "NEEDS_REVIEW", at));
    // Setting the same level again doesn't move the timestamp.
    await ok(setUnderstanding(user.id, t.id, "NEEDS_REVIEW", new Date("2026-12-20T10:00:00Z")));
    const row = (await db.topic.findUnique({ where: { id: t.id } }))!;
    expect(row).toMatchObject({ understanding: "NEEDS_REVIEW", understandingUpdatedAt: at, origin: "USER" });
    expect((await listSpaces(user.id))[0].needsReview).toBe(1);
    expect(understandingCounts(await listTopics(user.id, sp(spaceId))).NEEDS_REVIEW).toBe(1);
    expect(UnderstandingSchema.safeParse("EXPERT").success).toBe(false);
  });

  it("logs every understanding level, starting with the level at creation (ADR-039)", async () => {
    const user = await createTestUser("a@example.com");
    const other = await createTestUser("b@example.com");
    const spaceId = await newSpace(user.id);
    const t = await ok(addTopic(user.id, sp(spaceId), topic("Recursion")));
    // Later than the topic's creation (which uses the real clock), whatever today is.
    const day = (n: number) => new Date(Date.now() + n * 86_400_000);
    await ok(setUnderstanding(user.id, t.id, "STUDYING", day(1)));
    await ok(setUnderstanding(user.id, t.id, "STUDYING", day(2)));
    await ok(setUnderstanding(user.id, t.id, "PRACTICED", day(3)));

    const log = await listUnderstandingChanges(user.id, t.id);
    expect(log.map((c) => [c.from, c.to])).toEqual([
      [null, "ENCOUNTERED"],
      ["ENCOUNTERED", "STUDYING"],
      ["STUDYING", "PRACTICED"],
    ]);
    // Another student can neither change nor read it.
    expect((await setUnderstanding(other.id, t.id, "DEMONSTRATED")).ok).toBe(false);
    expect(await listUnderstandingChanges(other.id, t.id)).toEqual([]);
    expect(await db.topicUnderstandingChange.count({ where: { topicId: t.id } })).toBe(3);
  });

  it("deleting a topic deletes its subtopics; deleting the space deletes all topics", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const css = await ok(addTopic(user.id, sp(spaceId), topic("CSS")));
    await ok(addTopic(user.id, sp(spaceId), topic("Grid", css.id)));
    await ok(addTopic(user.id, sp(spaceId), topic("HTML")));
    await ok(deleteTopic(user.id, css.id));
    expect((await listTopics(user.id, sp(spaceId))).map((t) => t.name)).toEqual(["HTML"]);
    expect(await deleteSpace(user.id, spaceId)).toBe(true);
    expect(await db.topic.count()).toBe(0);
  });
});

describe("authorization: topics are private to their owner", () => {
  it("blocks every read and write across users, including using someone else's topic as a parent", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const spaceId = await newSpace(owner.id);
    const theirSpace = await newSpace(intruder.id, "Mine");
    const t = await ok(addTopic(owner.id, sp(spaceId), topic("Secret topic")));

    expect(await listTopics(intruder.id, sp(spaceId))).toEqual([]);
    expect(await addTopic(intruder.id, sp(spaceId), topic("Injected"))).toEqual({ ok: false, reason: "not-found" });
    expect(await addTopic(intruder.id, sp(theirSpace), topic("Child", t.id))).toEqual({ ok: false, reason: "parent-not-found" });
    expect(await renameTopic(intruder.id, t.id, "Hacked")).toEqual({ ok: false, reason: "not-found" });
    expect(await setUnderstanding(intruder.id, t.id, "DEMONSTRATED")).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteTopic(intruder.id, t.id)).toEqual({ ok: false, reason: "not-found" });

    // A parent from another of the owner's own spaces is refused too.
    const otherSpace = await newSpace(owner.id, "English");
    expect(await addTopic(owner.id, sp(otherSpace), topic("Child", t.id))).toEqual({ ok: false, reason: "parent-not-found" });

    const [kept] = await listTopics(owner.id, sp(spaceId));
    expect(kept).toMatchObject({ name: "Secret topic", understanding: "ENCOUNTERED" });
    expect(kept.children).toEqual([]);
  });
});
