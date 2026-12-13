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
import { JournalFilterSchema } from "./schema";
import { countActivities, createActivity, deleteActivity, getActivity, JOURNAL_PAGE_SIZE, listActivities, listFilterOptions, listJournalOptions, recentActivities, updateActivity } from "./service";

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
    expect((await listActivities(b.user.id))!.items).toEqual([]);
    // Another student's entry can't be used as a paging cursor either.
    expect(await listActivities(b.user.id, { after: entry.id })).toBeNull();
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
    const first = (await listActivities(a.user.id))!;
    expect(first.items).toHaveLength(JOURNAL_PAGE_SIZE);
    expect(first.items[0].title).toBe(`Entry ${total}`);
    const second = (await listActivities(a.user.id, { after: first.nextCursor! }))!;
    expect(second.items.map((x) => x.title)).toEqual(["Entry 3", "Entry 2", "Entry 1"]);
    expect(second.nextCursor).toBeNull();
  });
});

describe("timeline filters (H2)", () => {
  const filter = (o: Record<string, string>) => JournalFilterSchema.parse(o);
  const titles = async (userId: string, o: Record<string, string>, after?: string) =>
    (await listActivities(userId, { filter: filter(o), timeZone: "Africa/Addis_Ababa", after }))!.items.map((x) => x.title);

  it("filters by type, course, space, topic (with subtopics) and dates, combined with AND", async () => {
    const a = await world("a@example.com");
    const sub = await ok(addTopic(a.user.id, { kind: "space", id: a.spaceId }, TopicSchema.parse({ name: "Tail calls", parentId: a.topicId })));
    const courseTopic = await ok(addTopic(a.user.id, { kind: "course", id: a.courseId }, TopicSchema.parse({ name: "Stacks", parentId: "" })));
    await ok(createActivity(a.user.id, input({ title: "Lecture", type: "ATTENDED", date: "2026-12-01", courseId: a.courseId }), now));
    await ok(createActivity(a.user.id, input({ title: "Stack drill", date: "2026-12-05", topicIds: [courseTopic.id] }), now));
    await ok(createActivity(a.user.id, input({ title: "Recursion set", date: "2026-12-10", learningSpaceId: a.spaceId, topicIds: [a.topicId] }), now));
    await ok(createActivity(a.user.id, input({ title: "Tail call reading", type: "READ", date: "2026-12-12", time: "23:30", topicIds: [sub.id] }), now));

    expect(await titles(a.user.id, {})).toEqual(["Tail call reading", "Recursion set", "Stack drill", "Lecture"]);
    expect(await titles(a.user.id, { type: "READ" })).toEqual(["Tail call reading"]);
    // A course matches entries linked to it or to one of its topics.
    expect(await titles(a.user.id, { course: a.courseId })).toEqual(["Stack drill", "Lecture"]);
    // A space matches through its topics too, including subtopics.
    expect(await titles(a.user.id, { space: a.spaceId })).toEqual(["Tail call reading", "Recursion set"]);
    expect(await titles(a.user.id, { topic: a.topicId })).toEqual(["Tail call reading", "Recursion set"]);
    expect(await titles(a.user.id, { topic: sub.id })).toEqual(["Tail call reading"]);
    // Both ends included, as days in the student's zone: 23:30 on the 12th is still the 12th.
    expect(await titles(a.user.id, { from: "2026-12-05", to: "2026-12-12" })).toEqual(["Tail call reading", "Recursion set", "Stack drill"]);
    expect(await titles(a.user.id, { to: "2026-12-11" })).toEqual(["Recursion set", "Stack drill", "Lecture"]);
    // A backwards range is read the right way round; AND with type.
    expect(await titles(a.user.id, { from: "2026-12-12", to: "2026-12-01", type: "PRACTICED" })).toEqual(["Recursion set", "Stack drill"]);
  });

  it("drops malformed filters instead of failing", () => {
    expect(filter({ type: "SLEPT", course: "bad id!", from: "2026-02-31", to: "yesterday" })).toEqual({ type: undefined, course: undefined, space: undefined, topic: undefined, from: undefined, to: undefined });
  });

  it("pages through a filtered list", async () => {
    const a = await world("a@example.com");
    for (let i = 1; i <= JOURNAL_PAGE_SIZE + 2; i++) {
      await ok(createActivity(a.user.id, input({ title: `Course ${i}`, date: `2026-11-${String(i).padStart(2, "0")}`, courseId: a.courseId }), now));
      await ok(createActivity(a.user.id, input({ title: `Other ${i}`, date: `2026-11-${String(i).padStart(2, "0")}` }), now));
    }
    const first = (await listActivities(a.user.id, { filter: filter({ course: a.courseId }) }))!;
    expect(first.items).toHaveLength(JOURNAL_PAGE_SIZE);
    expect(first.items.every((x) => x.title.startsWith("Course"))).toBe(true);
    expect(await titles(a.user.id, { course: a.courseId }, first.nextCursor!)).toEqual(["Course 2", "Course 1"]);
  });

  it("another student's course, space or topic ID finds nothing", async () => {
    const a = await world("a@example.com");
    const b = await world("b@example.com");
    await ok(createActivity(b.user.id, input({ courseId: b.courseId, learningSpaceId: b.spaceId, topicIds: [b.topicId] }), now));
    for (const f of [{ course: b.courseId }, { space: b.spaceId }, { topic: b.topicId }] as Record<string, string>[]) expect(await titles(a.user.id, f)).toEqual([]);
    expect(await countActivities(a.user.id)).toBe(0);
    expect(await recentActivities(a.user.id, { course: b.courseId })).toEqual([]);
    const opts = await listFilterOptions(a.user.id);
    expect([...opts.courses, ...opts.spaces, ...opts.topics].map((x) => x.id).sort()).toEqual([a.courseId, a.spaceId, a.topicId].sort());
  });
});
