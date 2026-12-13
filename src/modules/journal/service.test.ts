import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { CourseSchema } from "@/modules/courses/schema";
import { createCourse, deleteCourse } from "@/modules/courses/service";
import { SpaceSchema, TopicSchema } from "@/modules/learning/schema";
import { createSpace, deleteSpace } from "@/modules/learning/service";
import { addTopic, listUnderstandingChanges } from "@/modules/learning/topics";
import { ResourceFormSchema } from "@/modules/library/schema";
import { createResource, deleteResource } from "@/modules/library/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { activityFormSchema } from "./schema";
import { createActivity, deleteActivity, getActivity, isOwnActivity, JOURNAL_PAGE_SIZE, listActivities, listJournalOptions, updateActivity } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const now = new Date("2026-12-13T17:00:00Z");
function input(o: Record<string, unknown> = {}) {
  const r = activityFormSchema("Africa/Addis_Ababa", now).safeParse({
    type: "PRACTICED",
    title: "Recursion exercises",
    description: "",
    date: "2026-12-13",
    time: "",
    durationMinutes: "45",
    courseId: "",
    learningSpaceId: "",
    learned: "Base cases first.",
    practiced: "",
    confusedBy: "",
    nextSteps: "",
    topicIds: [],
    resourceIds: [],
    understanding: {},
    ...o,
  });
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
}
async function ok<T extends { ok: boolean }>(p: Promise<T>) {
  const r = await p;
  if (!r.ok) throw new Error(`setup failed: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

async function world(email: string) {
  const user = await createTestUser(email);
  const space = await ok(createSpace(user.id, SpaceSchema.parse({ title: "Algorithms", description: "", icon: "code", color: "cobalt" })));
  const course = await ok(createCourse(user.id, CourseSchema.parse({ title: "Data Structures", code: "CS201", description: "", credits: "", status: "ACTIVE", termId: "" })));
  const topic = await ok(addTopic(user.id, { kind: "space", id: space.id }, TopicSchema.parse({ name: "Recursion", parentId: "" })));
  const resource = await ok(createResource(user.id, ResourceFormSchema.parse({ type: "LINK", title: "Recursion guide", url: "https://example.com/recursion", author: "", description: "" })));
  return { user, spaceId: space.id, courseId: course.id, topicId: topic.id, resourceId: resource.id };
}

describe("journal entries", () => {
  it("records an entry with its links, reflection and an understanding change", async () => {
    const a = await world("a@example.com");
    // After the topic was created (its first log row uses the real clock).
    const at = new Date(Date.now() + 60_000);
    const r = await ok(
      createActivity(
        a.user.id,
        input({ courseId: a.courseId, learningSpaceId: a.spaceId, topicIds: [a.topicId], resourceIds: [a.resourceId], understanding: { [a.topicId]: "PRACTICED" } }),
        at,
      ),
    );
    const entry = (await getActivity(a.user.id, r.id))!;
    expect(entry).toMatchObject({ type: "PRACTICED", durationMinutes: 45, learned: "Base cases first.", origin: "USER", hasTime: false });
    expect(entry.course?.id).toBe(a.courseId);
    expect(entry.learningSpace?.id).toBe(a.spaceId);
    expect(entry.topics.map((t) => t.topic.name)).toEqual(["Recursion"]);
    expect(entry.resources.map((x) => x.resource.title)).toEqual(["Recursion guide"]);
    expect(entry.understandingChanges.map((c) => [c.topic.name, c.from, c.to])).toEqual([["Recursion", "ENCOUNTERED", "PRACTICED"]]);

    const topic = (await db.topic.findUnique({ where: { id: a.topicId } }))!;
    expect(topic).toMatchObject({ understanding: "PRACTICED", understandingUpdatedAt: at });
    const log = await listUnderstandingChanges(a.user.id, a.topicId);
    expect(log.map((c) => [c.from, c.to, c.activity?.id ?? null])).toEqual([
      [null, "ENCOUNTERED", null],
      ["ENCOUNTERED", "PRACTICED", r.id],
    ]);
  });

  it("never links to another student's course, space, topic or resource, and saves nothing then", async () => {
    const a = await world("a@example.com");
    const b = await world("b@example.com");
    for (const foreign of [{ courseId: b.courseId }, { learningSpaceId: b.spaceId }, { topicIds: [b.topicId] }, { resourceIds: [b.resourceId] }]) {
      expect(await createActivity(a.user.id, input(foreign), now)).toEqual({ ok: false, reason: "target-not-found" });
    }
    expect(await db.learningActivity.count()).toBe(0);
    // An understanding change for a foreign topic that is also "linked" changes nothing.
    await createActivity(a.user.id, input({ topicIds: [b.topicId], understanding: { [b.topicId]: "DEMONSTRATED" } }), now);
    expect((await db.topic.findUnique({ where: { id: b.topicId } }))!.understanding).toBe("ENCOUNTERED");
  });

  it("keeps entries private: no reading, editing, deleting or paging through another student's", async () => {
    const a = await world("a@example.com");
    const b = await world("b@example.com");
    const entry = await ok(createActivity(a.user.id, input(), now));
    expect(await getActivity(b.user.id, entry.id)).toBeNull();
    expect(await updateActivity(b.user.id, entry.id, input({ title: "Hacked" }), now)).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteActivity(b.user.id, entry.id)).toBe(false);
    expect((await listActivities(b.user.id)).items).toEqual([]);
    expect(await isOwnActivity(b.user.id, entry.id)).toBe(false);
    expect((await getActivity(a.user.id, entry.id))!.title).toBe("Recursion exercises");
    // The form's options only list the student's own things.
    const options = await listJournalOptions(b.user.id);
    expect(options.resources.map((r) => r.id)).toEqual([b.resourceId]);
    expect(options.spaces.flatMap((s) => s.topics.map((t) => t.id))).toEqual([b.topicId]);
  });

  it("editing replaces the links and logs a new level with the entry", async () => {
    const a = await world("a@example.com");
    const second = await ok(addTopic(a.user.id, { kind: "course", id: a.courseId }, TopicSchema.parse({ name: "Trees", parentId: "" })));
    const entry = await ok(createActivity(a.user.id, input({ topicIds: [a.topicId], resourceIds: [a.resourceId] }), now));
    const later = new Date("2026-12-14T10:00:00Z");
    await ok(updateActivity(a.user.id, entry.id, input({ title: "Trees and recursion", topicIds: [second.id], resourceIds: [], understanding: { [second.id]: "STUDYING" } }), later));
    const row = (await getActivity(a.user.id, entry.id))!;
    expect(row.title).toBe("Trees and recursion");
    expect(row.topics.map((t) => t.topic.name)).toEqual(["Trees"]);
    expect(row.resources).toEqual([]);
    expect(row.understandingChanges.map((c) => [c.topic.name, c.to])).toEqual([["Trees", "STUDYING"]]);
    // Picking the level a topic already has adds nothing to the log.
    await ok(updateActivity(a.user.id, entry.id, input({ topicIds: [second.id], understanding: { [second.id]: "STUDYING" } }), later));
    expect(await db.topicUnderstandingChange.count({ where: { topicId: second.id } })).toBe(2);
  });

  it("deleting an entry keeps topics, resources and the understanding log; deleting what it links to keeps the entry", async () => {
    const a = await world("a@example.com");
    const entry = await ok(
      createActivity(a.user.id, input({ courseId: a.courseId, learningSpaceId: a.spaceId, topicIds: [a.topicId], resourceIds: [a.resourceId], understanding: { [a.topicId]: "STUDYING" } })),
    );
    const other = await ok(createActivity(a.user.id, input({ courseId: a.courseId, learningSpaceId: a.spaceId, resourceIds: [a.resourceId] }), now));

    expect(await deleteActivity(a.user.id, entry.id)).toBe(true);
    expect(await db.topic.count({ where: { id: a.topicId } })).toBe(1);
    expect(await db.resource.count({ where: { id: a.resourceId } })).toBe(1);
    const log = await listUnderstandingChanges(a.user.id, a.topicId);
    expect(log.map((c) => [c.to, c.activity])).toEqual([["ENCOUNTERED", null], ["STUDYING", null]]);

    await deleteResource(a.user.id, a.resourceId);
    await deleteSpace(a.user.id, a.spaceId);
    await deleteCourse(a.user.id, a.courseId, "Data Structures");
    const kept = (await getActivity(a.user.id, other.id))!;
    expect(kept).toMatchObject({ courseId: null, learningSpaceId: null });
    expect(kept.resources).toEqual([]);
  });

  it("lists newest first, a page at a time", async () => {
    const a = await world("a@example.com");
    const total = JOURNAL_PAGE_SIZE + 3;
    for (let i = 1; i <= total; i++) {
      await ok(createActivity(a.user.id, input({ title: `Entry ${i}`, date: `2026-11-${String(i).padStart(2, "0")}` }), now));
    }
    const first = await listActivities(a.user.id);
    expect(first.items).toHaveLength(JOURNAL_PAGE_SIZE);
    expect(first.items[0].title).toBe(`Entry ${total}`);
    const second = await listActivities(a.user.id, first.nextCursor!);
    expect(second.items.map((x) => x.title)).toEqual(["Entry 3", "Entry 2", "Entry 1"]);
    expect(second.nextCursor).toBeNull();
  });
});
