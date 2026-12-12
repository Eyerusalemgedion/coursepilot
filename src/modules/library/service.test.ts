import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { CourseSchema } from "@/modules/courses/schema";
import { createCourse } from "@/modules/courses/service";
import { SpaceSchema, TopicSchema } from "@/modules/learning/schema";
import { createSpace, deleteSpace } from "@/modules/learning/service";
import { addTopic } from "@/modules/learning/topics";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { LinkTargetSchema, ResourceFormSchema } from "./schema";
import { countResourcesByType, createResource, deleteResource, getResource, linkResource, listLinkTargets, listResources, listResourcesFor, unlinkResource, updateResource } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const form = (o: Record<string, string>) => ResourceFormSchema.safeParse({ type: "LINK", title: "", url: "", author: "", description: "", ...o });
const entry = (o: Record<string, string>) => {
  const r = form(o);
  if (!r.success) throw new Error(JSON.stringify(r.error.issues));
  return r.data;
};
const target = (s: string) => LinkTargetSchema.parse(s);

async function newSpace(userId: string, title = "Web Development") {
  const r = await createSpace(userId, SpaceSchema.parse({ title, description: "", icon: "code", color: "cobalt" }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function newCourse(userId: string, title = "Web Programming") {
  const r = await createCourse(userId, CourseSchema.parse({ title, code: "", description: "", credits: "", status: "ACTIVE", termId: "" }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function created(p: ReturnType<typeof createResource>) {
  const r = await p;
  if (!r.ok) throw new Error("setup");
  return r.id;
}

describe("entry rules", () => {
  it("validates each type and never stores anything but http(s) links", () => {
    expect(entry({ url: "https://www.example.com/css/grid" })).toMatchObject({ type: "LINK", title: "example.com/css/grid", domain: "example.com" });
    expect(entry({ url: "https://youtu.be/dQw4w9WgXcQ" })).toMatchObject({ type: "YOUTUBE", youtubeId: "dQw4w9WgXcQ", domain: "youtu.be" });
    expect(entry({ type: "BOOK", title: "Eloquent JavaScript", author: "Marijn Haverbeke" })).toMatchObject({ url: null, author: "Marijn Haverbeke" });
    expect(entry({ type: "NOTE", title: "Flexbox vs grid", description: "Grid for 2D.", url: "https://ignored.example" })).toMatchObject({ url: null, domain: null });
    expect(entry({ type: "LINK", url: "https://example.com", author: "dropped" }).author).toBeNull();

    expect(form({ url: "" }).success).toBe(false); // a link needs a URL
    expect(form({ url: "javascript:alert(1)" }).success).toBe(false);
    expect(form({ type: "YOUTUBE", url: "https://www.youtube.com/playlist?list=PL1" }).success).toBe(false);
    expect(form({ type: "COURSE", title: "CS50" }).success).toBe(false);
    expect(form({ type: "BOOK" }).success).toBe(false); // no title, no URL
    expect(form({ type: "NOTE", title: "Empty" }).success).toBe(false);
    expect(LinkTargetSchema.safeParse("space:abc").success).toBe(true);
    expect(LinkTargetSchema.safeParse("user:abc").success).toBe(false);
    expect(LinkTargetSchema.safeParse("space:../../x").success).toBe(false);
  });

  it("the database refuses non-web URLs and a link with no target or two", async () => {
    const user = await createTestUser("a@example.com");
    await expect(db.resource.create({ data: { userId: user.id, type: "LINK", title: "x", url: "javascript:alert(1)" } })).rejects.toThrow();
    const id = await created(createResource(user.id, entry({ url: "https://example.com" })));
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    await expect(db.resourceLink.create({ data: { userId: user.id, resourceId: id } })).rejects.toThrow();
    await expect(db.resourceLink.create({ data: { userId: user.id, resourceId: id, learningSpaceId: spaceId, courseId } })).rejects.toThrow();
  });
});

describe("Library", () => {
  it("creates with links, lists, filters, searches, edits and deletes", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    const grid = await created(createResource(user.id, entry({ title: "CSS Grid guide", url: "https://css-tricks.com/grid" }), [target(`space:${spaceId}`), target(`course:${courseId}`)]));
    await created(createResource(user.id, entry({ type: "BOOK", title: "Eloquent JavaScript", author: "Marijn Haverbeke" })));
    await created(createResource(user.id, entry({ url: "https://youtu.be/dQw4w9WgXcQ", title: "Flexbox in 10 minutes" })));

    expect((await listResources(user.id)).map((r) => r.title)).toEqual(["Flexbox in 10 minutes", "Eloquent JavaScript", "CSS Grid guide"]);
    expect((await listResources(user.id, { type: "BOOK" })).map((r) => r.title)).toEqual(["Eloquent JavaScript"]);
    expect((await listResources(user.id, { q: "haverbeke" })).map((r) => r.title)).toEqual(["Eloquent JavaScript"]);
    expect((await listResources(user.id, { q: "css-tricks" })).map((r) => r.title)).toEqual(["CSS Grid guide"]);
    expect(await countResourcesByType(user.id)).toEqual({ LINK: 1, BOOK: 1, YOUTUBE: 1 });

    const r = (await getResource(user.id, grid))!;
    expect(r.links.map((l) => l.learningSpace?.title ?? l.course?.title)).toEqual(["Web Development", "Web Programming"]);

    expect(await updateResource(user.id, grid, entry({ title: "Grid guide", url: "https://css-tricks.com/grid" }))).toEqual({ ok: true, id: grid });
    expect(await deleteResource(user.id, grid)).toBe(true);
    expect(await db.resourceLink.count()).toBe(0);
    expect(await db.learningSpace.count()).toBe(1);
  });

  it("links once per target, shows resources on space and course pages including via topics, and unlinks", async () => {
    const user = await createTestUser("a@example.com");
    const spaceId = await newSpace(user.id);
    const courseId = await newCourse(user.id);
    const t = await addTopic(user.id, { kind: "space", id: spaceId }, TopicSchema.parse({ name: "Grid", parentId: "" }));
    if (!t.ok) throw new Error("setup");
    const id = await created(createResource(user.id, entry({ url: "https://example.com/grid" })));
    await linkResource(user.id, id, target(`topic:${t.id}`));
    await linkResource(user.id, id, target(`topic:${t.id}`));
    await linkResource(user.id, id, target(`space:${spaceId}`));
    expect(await db.resourceLink.count()).toBe(2);

    const forSpace = await listResourcesFor(user.id, { kind: "space", id: spaceId });
    expect(forSpace).toHaveLength(1);
    expect(forSpace[0]).toMatchObject({ direct: true, via: ["Grid"] });
    expect(await listResourcesFor(user.id, { kind: "course", id: courseId })).toEqual([]);

    const targets = await listLinkTargets(user.id);
    expect(targets.spaces[0].topics.map((x) => x.name)).toEqual(["Grid"]);

    const links = (await getResource(user.id, id))!.links;
    expect(await unlinkResource(user.id, links[0].id)).toBe(id);
    expect((await getResource(user.id, id))!.links).toHaveLength(1);
    // Deleting the space removes its links but keeps the resource.
    await deleteSpace(user.id, spaceId);
    expect(await db.resourceLink.count()).toBe(0);
    expect(await db.resource.count()).toBe(1);
  });
});

describe("authorization: the Library is private", () => {
  it("never shows, edits or links another student's resources, and never links to their spaces, courses or topics", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const ownerSpace = await newSpace(owner.id);
    const ownerCourse = await newCourse(owner.id);
    const ot = await addTopic(owner.id, { kind: "space", id: ownerSpace }, TopicSchema.parse({ name: "Secret", parentId: "" }));
    if (!ot.ok) throw new Error("setup");
    const ownerRes = await created(createResource(owner.id, entry({ title: "Private notes", type: "NOTE", description: "mine" }), [target(`space:${ownerSpace}`)]));
    const theirRes = await created(createResource(intruder.id, entry({ url: "https://example.com" })));

    expect(await listResources(intruder.id)).toHaveLength(1);
    expect(await getResource(intruder.id, ownerRes)).toBeNull();
    expect(await updateResource(intruder.id, ownerRes, entry({ url: "https://evil.example" }))).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteResource(intruder.id, ownerRes)).toBe(false);
    expect(await linkResource(intruder.id, ownerRes, target(`space:${ownerSpace}`))).toEqual({ ok: false, reason: "not-found" });
    for (const t of [`space:${ownerSpace}`, `course:${ownerCourse}`, `topic:${ot.id}`]) {
      expect(await linkResource(intruder.id, theirRes, target(t))).toEqual({ ok: false, reason: "target-not-found" });
    }
    // Creating with someone else's target saves nothing at all.
    expect(await createResource(intruder.id, entry({ url: "https://example.com/2" }), [target(`course:${ownerCourse}`)])).toEqual({ ok: false, reason: "target-not-found" });
    expect(await db.resource.count({ where: { userId: intruder.id } })).toBe(1);

    const ownerLink = (await getResource(owner.id, ownerRes))!.links[0];
    expect(await unlinkResource(intruder.id, ownerLink.id)).toBeNull();
    expect(await listResourcesFor(intruder.id, { kind: "space", id: ownerSpace })).toEqual([]);
    const targets = await listLinkTargets(intruder.id);
    expect(targets.spaces).toEqual([]);
    expect(targets.courses).toEqual([]);

    expect((await getResource(owner.id, ownerRes))!).toMatchObject({ title: "Private notes", description: "mine" });
    expect((await getResource(owner.id, ownerRes))!.links).toHaveLength(1);
  });
});
