import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { SpaceSchema, TopicSchema } from "@/modules/learning/schema";
import { createSpace, setSpaceArchived } from "@/modules/learning/service";
import { addTopic, setUnderstanding } from "@/modules/learning/topics";
import { ResourceFormSchema } from "@/modules/library/schema";
import { createResource } from "@/modules/library/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { continuation, continueLearning, listQuestions, needsPractice, questionCounts, reopenQuestion, resolveQuestion } from "./questions";
import { activityFormSchema } from "./schema";
import { createActivity, getActivity, updateActivity } from "./service";

// H6: open questions, needs practice and Continue.
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const tz = "Africa/Addis_Ababa";
const DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);

function input(o: Record<string, unknown> = {}) {
  return activityFormSchema(tz).parse({
    type: "STUDIED", title: "Entry", description: "", date: today(), time: "", durationMinutes: "", courseId: "", learningSpaceId: "",
    learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds: [], resourceIds: [], understanding: {}, ...o,
  });
}
async function entry(userId: string, o: Record<string, unknown> = {}) {
  const r = await createActivity(userId, input(o));
  if (!r.ok) throw new Error(`setup: ${r.reason}`);
  return r.id;
}
async function space(userId: string, title = "Algorithms") {
  const r = await createSpace(userId, SpaceSchema.parse({ title, description: "", icon: "code", color: "cobalt" }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function topic(userId: string, spaceId: string, name: string) {
  const r = await addTopic(userId, { kind: "space", id: spaceId }, TopicSchema.parse({ name, parentId: "" }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}

describe("open questions", () => {
  it("an entry with 'What confused me' is open until resolved, and can be reopened", async () => {
    const user = await createTestUser("a@example.com");
    const q = await entry(user.id, { title: "Recursion", confusedBy: "Why does the stack overflow?" });
    const plain = await entry(user.id, { title: "No question" });

    expect((await listQuestions(user.id, "open")).items.map((a) => a.id)).toEqual([q]);
    expect(await resolveQuestion(user.id, plain, "nothing to resolve")).toBe(false);
    expect(await resolveQuestion(user.id, q, "No base case.")).toBe(true);
    expect(await questionCounts(user.id)).toEqual({ open: 0, resolved: 1 });
    const resolved = (await listQuestions(user.id, "resolved")).items[0];
    expect(resolved).toMatchObject({ id: q, questionAnswer: "No base case." });
    expect(resolved.questionResolvedAt).toBeInstanceOf(Date);

    expect(await reopenQuestion(user.id, q)).toBe(true);
    expect(await getActivity(user.id, q)).toMatchObject({ questionResolvedAt: null, questionAnswer: null });
    expect(await reopenQuestion(user.id, q)).toBe(false);
  });

  it("removing 'What confused me' from an entry removes its resolution too", async () => {
    const user = await createTestUser("a@example.com");
    const q = await entry(user.id, { title: "Recursion", confusedBy: "Why?" });
    await resolveQuestion(user.id, q, "Because.");
    expect((await updateActivity(user.id, q, input({ title: "Recursion" }))).ok).toBe(true);
    expect(await getActivity(user.id, q)).toMatchObject({ confusedBy: null, questionResolvedAt: null, questionAnswer: null });
  });

  it("the database refuses a resolution without a question, or an answer without a resolution", async () => {
    const user = await createTestUser("a@example.com");
    const id = await entry(user.id);
    await expect(db.learningActivity.update({ where: { id }, data: { questionResolvedAt: new Date() } })).rejects.toThrow();
    const q = await entry(user.id, { confusedBy: "?" });
    await expect(db.learningActivity.update({ where: { id: q }, data: { questionAnswer: "x" } })).rejects.toThrow();
    await expect(db.learningActivity.update({ where: { id: q }, data: { continuesId: q } })).rejects.toThrow();
  });
});

describe("needs practice", () => {
  it("lists Needs review topics, and Studying topics with no Practiced entry for 14 days", async () => {
    const user = await createTestUser("a@example.com");
    const s = await space(user.id);
    const review = await topic(user.id, s, "Graphs");
    const stale = await topic(user.id, s, "Recursion");
    const practiced = await topic(user.id, s, "Sorting");
    const fresh = await topic(user.id, s, "Heaps");
    await topic(user.id, s, "Tries"); // Encountered: not listed

    const longAgo = new Date(Date.now() - 30 * DAY);
    await setUnderstanding(user.id, review, "NEEDS_REVIEW");
    for (const t of [stale, practiced]) await setUnderstanding(user.id, t, "STUDYING", longAgo);
    await setUnderstanding(user.id, fresh, "STUDYING"); // only just started
    await entry(user.id, { type: "PRACTICED", title: "Sorting drills", topicIds: [practiced] });
    // A Practiced entry from long ago doesn't count.
    const old = new Date(Date.now() - 20 * DAY).toISOString().slice(0, 10);
    await entry(user.id, { type: "PRACTICED", title: "Old recursion drills", date: old, topicIds: [stale] });

    const list = await needsPractice(user.id);
    expect(list.map((t) => [t.name, t.reason])).toEqual([
      ["Graphs", "needs-review"],
      ["Recursion", "not-practiced"],
    ]);
    expect(list[1].lastPracticed?.occurredAt.toISOString().slice(0, 10)).toBe(old);

    // Archived spaces are left out.
    await setSpaceArchived(user.id, s, true);
    expect(await needsPractice(user.id)).toEqual([]);
  });
});

describe("continue", () => {
  it("pre-fills from an entry, links the new entry to it, and drops it from Continue learning", async () => {
    const user = await createTestUser("a@example.com");
    const s = await space(user.id);
    const t = await topic(user.id, s, "Recursion");
    const res = await createResource(user.id, ResourceFormSchema.parse({ type: "NOTE", title: "Notes", url: "", author: "", description: "x" }));
    if (!res.ok) throw new Error("setup");
    const first = await entry(user.id, { title: "Lecture", learningSpaceId: s, topicIds: [t], resourceIds: [res.id], nextSteps: "Do exercises 1-5." });
    await entry(user.id, { title: "No next steps" });

    expect((await continueLearning(user.id)).map((a) => a.id)).toEqual([first]);
    const from = await continuation(user.id, first);
    expect(from).toMatchObject({ learningSpaceId: s, nextSteps: "Do exercises 1-5.", topics: [{ topicId: t }] });
    expect(from!.resources.map((r) => r.resource.id)).toEqual([res.id]);

    const second = await entry(user.id, { title: "Exercises", continuesId: first });
    expect((await getActivity(user.id, first))!.continuedBy.map((c) => c.id)).toEqual([second]);
    expect((await getActivity(user.id, second))!.continues?.id).toBe(first);
    expect(await continueLearning(user.id)).toEqual([]);
    // Deleting the earlier entry keeps the later one.
    await db.learningActivity.delete({ where: { id: first } });
    expect((await getActivity(user.id, second))!.continuesId).toBeNull();
  });
});

describe("authorization: questions, practice and Continue are private", () => {
  it("never resolves, reopens, lists or continues another student's entries", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const q = await entry(owner.id, { title: "Secret", confusedBy: "?", nextSteps: "More." });
    const s = await space(owner.id);
    const t = await topic(owner.id, s, "Secret topic");
    await setUnderstanding(owner.id, t, "NEEDS_REVIEW");

    expect(await resolveQuestion(intruder.id, q, "hijack")).toBe(false);
    expect((await listQuestions(intruder.id, "open")).items).toEqual([]);
    expect(await needsPractice(intruder.id)).toEqual([]);
    expect(await continueLearning(intruder.id)).toEqual([]);
    expect(await continuation(intruder.id, q)).toBeNull();
    expect(await createActivity(intruder.id, input({ title: "Mine", continuesId: q }))).toEqual({ ok: false, reason: "target-not-found" });

    await resolveQuestion(owner.id, q, null);
    expect(await reopenQuestion(intruder.id, q)).toBe(false);
    expect((await getActivity(owner.id, q))!.questionResolvedAt).not.toBeNull();
  });
});
