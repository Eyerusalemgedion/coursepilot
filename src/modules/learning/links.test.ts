import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { CourseSchema } from "@/modules/courses/schema";
import { createCourse, deleteCourse } from "@/modules/courses/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { SpaceSchema, TopicSchema } from "./schema";
import { linkCourse, listCourseSpaces, listSpaceCourses, unlinkCourse } from "./links";
import { createSpace, deleteSpace } from "./service";
import { addTopic, deleteTopic, listTopics, renameTopic, setUnderstanding } from "./topics";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function newSpace(userId: string, title = "Web Development") {
  const r = await createSpace(userId, SpaceSchema.parse({ title, description: "", icon: "code", color: "cobalt" }));
  if (!r.ok) throw new Error("setup failed");
  return r.id;
}
async function newCourse(userId: string, title = "Web Programming") {
  const r = await createCourse(userId, CourseSchema.parse({ title, code: "", description: "", credits: "", status: "ACTIVE", termId: "" }));
  if (!r.ok) throw new Error("setup failed");
  return r.id;
}
const topic = (name: string, parentId = "") => TopicSchema.parse({ name, parentId });
const course = (id: string) => ({ kind: "course" as const, id });
const space = (id: string) => ({ kind: "space" as const, id });

describe("space ↔ course links", () => {
  it("links, lists from both sides, ignores a second link, and unlinks without touching either side", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    expect(await linkCourse(user.id, spaceId, courseId)).toEqual({ ok: true });
    expect(await linkCourse(user.id, spaceId, courseId)).toEqual({ ok: true });
    expect(await db.spaceCourse.count()).toBe(1);
    expect((await listSpaceCourses(user.id, spaceId)).map((c) => c.title)).toEqual(["Web Programming"]);
    expect((await listCourseSpaces(user.id, courseId)).map((s) => s.title)).toEqual(["Web Development"]);

    expect(await unlinkCourse(user.id, spaceId, courseId)).toBe(true);
    expect(await listSpaceCourses(user.id, spaceId)).toEqual([]);
    expect(await db.learningSpace.count()).toBe(1);
    expect(await db.course.count()).toBe(1);
  });

  it("deleting either side removes the link", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    const otherCourse = await newCourse(user.id, "Databases");
    await linkCourse(user.id, spaceId, courseId);
    await linkCourse(user.id, spaceId, otherCourse);
    await deleteCourse(user.id, courseId, "Web Programming");
    expect((await listSpaceCourses(user.id, spaceId)).map((c) => c.title)).toEqual(["Databases"]);
    await deleteSpace(user.id, spaceId);
    expect(await db.spaceCourse.count()).toBe(0);
  });
});

describe("course topics", () => {
  it("a course has its own outline, separate from spaces, with the same rules", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    const sorting = await addTopic(user.id, course(courseId), topic("Sorting"));
    if (!sorting.ok) throw new Error("setup failed");
    expect(sorting.scope).toEqual({ kind: "course", id: courseId });
    await addTopic(user.id, course(courseId), topic("Merge sort", sorting.id));
    // Same name in a space is fine; duplicate in the course is not.
    expect((await addTopic(user.id, space(spaceId), topic("Sorting"))).ok).toBe(true);
    expect(await addTopic(user.id, course(courseId), topic("SORTING"))).toEqual({ ok: false, reason: "duplicate-name" });
    // A course topic can't be the parent of a space topic.
    expect(await addTopic(user.id, space(spaceId), topic("Child", sorting.id))).toEqual({ ok: false, reason: "parent-not-found" });

    const outline = await listTopics(user.id, course(courseId));
    expect(outline.map((t) => [t.name, t.children.map((c) => c.name)])).toEqual([["Sorting", ["Merge sort"]]]);
    expect((await listTopics(user.id, space(spaceId))).map((t) => t.name)).toEqual(["Sorting"]);

    expect(await setUnderstanding(user.id, sorting.id, "PRACTICED")).toEqual({ ok: true, id: sorting.id, scope: course(courseId) });
    expect(await deleteTopic(user.id, sorting.id)).toEqual({ ok: true, id: sorting.id, scope: course(courseId) });
    expect(await listTopics(user.id, course(courseId))).toEqual([]);
  });

  it("the database refuses a topic with no owner or with two", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    await expect(db.topic.create({ data: { userId: user.id, name: "Orphan" } })).rejects.toThrow();
    await expect(db.topic.create({ data: { userId: user.id, name: "Both", learningSpaceId: spaceId, courseId } })).rejects.toThrow();
  });

  it("deleting a course deletes its topics", async () => {
    const user = await createTestUser("a@example.com");
    const courseId = await newCourse(user.id);
    await addTopic(user.id, course(courseId), topic("Sorting"));
    await deleteCourse(user.id, courseId, "Web Programming");
    expect(await db.topic.count()).toBe(0);
  });
});

describe("authorization: links and course topics are private", () => {
  it("never links to, lists, or edits another student's spaces, courses or course topics", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const ownerSpace = await newSpace(owner.id);
    const ownerCourse = await newCourse(owner.id);
    const intruderSpace = await newSpace(intruder.id, "Mine");
    const intruderCourse = await newCourse(intruder.id, "My course");
    await linkCourse(owner.id, ownerSpace, ownerCourse);
    const t = await addTopic(owner.id, course(ownerCourse), topic("Secret"));
    if (!t.ok) throw new Error("setup failed");

    // Linking across users fails in both directions.
    expect(await linkCourse(intruder.id, intruderSpace, ownerCourse)).toEqual({ ok: false, reason: "course-not-found" });
    expect(await linkCourse(intruder.id, ownerSpace, intruderCourse)).toEqual({ ok: false, reason: "not-found" });
    expect(await linkCourse(owner.id, ownerSpace, intruderCourse)).toEqual({ ok: false, reason: "course-not-found" });
    expect(await listSpaceCourses(intruder.id, ownerSpace)).toEqual([]);
    expect(await listCourseSpaces(intruder.id, ownerCourse)).toEqual([]);
    expect(await unlinkCourse(intruder.id, ownerSpace, ownerCourse)).toBe(false);

    expect(await listTopics(intruder.id, course(ownerCourse))).toEqual([]);
    expect(await addTopic(intruder.id, course(ownerCourse), topic("Injected"))).toEqual({ ok: false, reason: "not-found" });
    expect(await renameTopic(intruder.id, t.id, "Hacked")).toEqual({ ok: false, reason: "not-found" });
    expect(await setUnderstanding(intruder.id, t.id, "DEMONSTRATED")).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteTopic(intruder.id, t.id)).toEqual({ ok: false, reason: "not-found" });

    expect((await listSpaceCourses(owner.id, ownerSpace)).map((c) => c.id)).toEqual([ownerCourse]);
    expect((await listTopics(owner.id, course(ownerCourse)))[0]).toMatchObject({ name: "Secret", understanding: "ENCOUNTERED" });
  });
});
