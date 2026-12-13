import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { CourseSchema } from "@/modules/courses/schema";
import { createCourse } from "@/modules/courses/service";
import { SpaceSchema, TopicSchema } from "@/modules/learning/schema";
import { createSpace } from "@/modules/learning/service";
import { addTopic, setUnderstanding } from "@/modules/learning/topics";
import { LinkTargetSchema, ResourceFormSchema } from "@/modules/library/schema";
import { createResource } from "@/modules/library/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { activityFormSchema } from "./schema";
import { createActivity } from "./service";
import { getTopicHistory, listTopicIndex } from "./topics";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const tz = "Africa/Addis_Ababa";
const now = new Date("2026-12-13T17:00:00Z");
function input(o: Record<string, unknown> = {}) {
  const r = activityFormSchema(tz, now).safeParse({
    type: "STUDIED", title: "Entry", description: "", date: "2026-12-10", time: "", durationMinutes: "", courseId: "", learningSpaceId: "",
    learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds: [], resourceIds: [], understanding: {}, ...o,
  });
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
}
async function ok<T extends { ok: boolean }>(p: Promise<T>) {
  const r = await p;
  if (!r.ok) throw new Error(`setup failed: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}
const link = (o: Record<string, string>) => ResourceFormSchema.parse({ type: "LINK", title: "", url: "", author: "", description: "", ...o });

async function world(email: string) {
  const user = await createTestUser(email);
  const space = await ok(createSpace(user.id, SpaceSchema.parse({ title: "Algorithms", description: "", icon: "code", color: "cobalt" })));
  const topic = await ok(addTopic(user.id, { kind: "space", id: space.id }, TopicSchema.parse({ name: "Recursion", parentId: "" })));
  const sub = await ok(addTopic(user.id, { kind: "space", id: space.id }, TopicSchema.parse({ name: "Tail calls", parentId: topic.id })));
  return { user, spaceId: space.id, topicId: topic.id, subId: sub.id };
}

describe("topic history (H3)", () => {
  it("collects understanding over time, entries (with subtopics), Library entries and confusions", async () => {
    const a = await world("a@example.com");
    const later = new Date(Date.now() + 60_000);
    const guide = await ok(createResource(a.user.id, link({ title: "Recursion guide", url: "https://example.com/r" }), [LinkTargetSchema.parse(`topic:${a.topicId}`)]));
    const video = await ok(createResource(a.user.id, link({ title: "Tail call video", url: "https://example.com/t" })));
    await ok(createResource(a.user.id, link({ title: "Unrelated", url: "https://example.com/u" })));
    const e1 = await ok(createActivity(a.user.id, input({ title: "First try", topicIds: [a.topicId], understanding: { [a.topicId]: "STUDYING" }, confusedBy: "Base cases" }), later));
    await ok(createActivity(a.user.id, input({ title: "Tail calls", date: "2026-12-12", topicIds: [a.subId], resourceIds: [video.id] }), later));
    await ok(createActivity(a.user.id, input({ title: "Other topic" })));
    await ok(setUnderstanding(a.user.id, a.topicId, "PRACTICED", new Date(later.getTime() + 60_000)));

    const h = (await getTopicHistory(a.user.id, a.topicId, tz))!;
    expect(h.topic.name).toBe("Recursion");
    expect(h.topic.children.map((c) => c.name)).toEqual(["Tail calls"]);
    expect(h.changes.map((c) => [c.from, c.to, c.activity?.id ?? null])).toEqual([
      [null, "ENCOUNTERED", null],
      ["ENCOUNTERED", "STUDYING", e1.id],
      ["STUDYING", "PRACTICED", null],
    ]);
    expect(h.entries.map((e) => e.title)).toEqual(["Tail calls", "First try"]);
    expect(h.resources.map((r) => [r.title, r.linked])).toEqual([
      ["Recursion guide", true],
      ["Tail call video", false],
    ]);
    expect(h.resources[0].id).toBe(guide.id);
    expect(h.confusions.map((c) => c.confusedBy)).toEqual(["Base cases"]);

    // A subtopic's history covers only itself.
    const sub = (await getTopicHistory(a.user.id, a.subId, tz))!;
    expect(sub.topic.parent?.name).toBe("Recursion");
    expect(sub.entries.map((e) => e.title)).toEqual(["Tail calls"]);
  });

  it("is private: another student gets nothing, and their data never shows up", async () => {
    const a = await world("a@example.com");
    const b = await world("b@example.com");
    await ok(createActivity(b.user.id, input({ title: "B's entry", topicIds: [b.topicId], confusedBy: "secret" })));
    expect(await getTopicHistory(a.user.id, b.topicId, tz)).toBeNull();
    const h = (await getTopicHistory(a.user.id, a.topicId, tz))!;
    expect(h.entries).toEqual([]);
    expect(h.confusions).toEqual([]);
    const index = await listTopicIndex(a.user.id);
    expect(index.spaces.flatMap((s) => s.topics.map((t) => t.id)).sort()).toEqual([a.topicId, a.subId].sort());
    expect(index.courses).toEqual([]);
  });

  it("indexes topics by space and course with entry counts and the last entry date", async () => {
    const a = await world("a@example.com");
    const course = await ok(createCourse(a.user.id, CourseSchema.parse({ title: "Data Structures", code: "CS201", description: "", credits: "", status: "ACTIVE", termId: "" })));
    const stacks = await ok(addTopic(a.user.id, { kind: "course", id: course.id }, TopicSchema.parse({ name: "Stacks", parentId: "" })));
    await ok(createActivity(a.user.id, input({ date: "2026-12-01", topicIds: [a.topicId] })));
    await ok(createActivity(a.user.id, input({ date: "2026-12-09", topicIds: [a.topicId, stacks.id] })));

    const index = await listTopicIndex(a.user.id);
    const recursion = index.spaces[0].topics.find((t) => t.id === a.topicId)!;
    expect(recursion._count.activityLinks).toBe(2);
    expect(recursion.activityLinks[0].activity.occurredAt.toISOString()).toBe("2026-12-09T09:00:00.000Z");
    expect(index.spaces[0].topics.find((t) => t.id === a.subId)!._count.activityLinks).toBe(0);
    expect(index.courses.map((c) => [c.title, c.topics.map((t) => t.name)])).toEqual([["Data Structures", ["Stacks"]]]);
  });
});
