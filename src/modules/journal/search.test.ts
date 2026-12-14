import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { SpaceSchema, TopicSchema } from "@/modules/learning/schema";
import { createSpace } from "@/modules/learning/service";
import { addTopic } from "@/modules/learning/topics";
import { ResourceFormSchema } from "@/modules/library/schema";
import { createResource } from "@/modules/library/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { activityFormSchema } from "./schema";
import { searchLearning } from "./search";
import { createActivity } from "./service";

// H5: full-text search, language-neutral with prefix matching (ADR-041).
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const now = new Date("2026-12-13T17:00:00Z");
const tz = "Africa/Addis_Ababa";

async function entry(userId: string, o: Record<string, unknown>) {
  const input = activityFormSchema(tz, now).parse({
    type: "STUDIED", title: "Entry", description: "", date: "2026-12-13", time: "", durationMinutes: "", courseId: "", learningSpaceId: "",
    learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds: [], resourceIds: [], understanding: {}, ...o,
  });
  const r = await createActivity(userId, input, now);
  if (!r.ok) throw new Error("setup");
  return r.id;
}
async function resource(userId: string, o: Record<string, string>) {
  const r = await createResource(userId, ResourceFormSchema.parse({ type: "NOTE", title: "", url: "", author: "", description: "", ...o }));
  if (!r.ok) throw new Error("setup");
  return r.id;
}
const search = (userId: string, query: string, filter = {}) => searchLearning(userId, { query, filter, timeZone: tz });

describe("searchLearning", () => {
  it("finds entries, Library entries and topics by the start of a word, and says where it matched", async () => {
    const user = await createTestUser("a@example.com");
    const space = await createSpace(user.id, SpaceSchema.parse({ title: "Algorithms", description: "", icon: "code", color: "cobalt" }));
    if (!space.ok) throw new Error("setup");
    await addTopic(user.id, { kind: "space", id: space.id }, TopicSchema.parse({ name: "Recursion", parentId: "" }));
    const e1 = await entry(user.id, { title: "Sorting practice", confusedBy: "Why recursion overflows the stack." });
    const e2 = await entry(user.id, { title: "Recursion lecture" });
    await entry(user.id, { title: "Graphs" });
    const note = await resource(user.id, { title: "Call stacks", description: "# Recursive calls\n\nEach call gets a **frame**." });

    const r = await search(user.id, "recurs");
    // The title match ranks first (weight A), then the reflection (weight B).
    expect(r.entries.map((e) => e.activity.id)).toEqual([e2, e1]);
    expect(r.entries[1].matches.map((m) => m.field)).toEqual(["confusedBy"]);
    expect(r.entries[1].matches[0].snippet.match).toBe("recursion");
    expect(r.resources.map((x) => x.resource.id)).toEqual([note]);
    expect(r.resources[0].matches.map((m) => m.field)).toEqual(["description"]);
    expect(r.topics.map((t) => t.name)).toEqual(["Recursion"]);

    // Every word must match somewhere.
    expect((await search(user.id, "recursion stack")).entries.map((e) => e.activity.id)).toEqual([e1]);
    expect((await search(user.id, "nothingmatches")).entries).toEqual([]);
    expect((await search(user.id, "  ")).entries).toEqual([]);
  });

  it("finds Amharic text separated by the Ethiopic word space ፡ and ended by ።", async () => {
    const user = await createTestUser("a@example.com");
    const e = await entry(user.id, { title: "የአማርኛ ማስታወሻ", learned: "ዛሬ፡ስለ፡ተደጋጋሚነት፡ተማርኩ። መነሻ ሁኔታ፡መጀመሪያ።" });
    const n = await resource(user.id, { title: "ትምህርት", description: "ሰላም ዓለም፡ትምህርት።" });

    for (const q of ["ተደጋጋሚነት", "ተደጋ", "ተማርኩ", "መጀመሪያ", "ስለ ተማርኩ"]) {
      expect((await search(user.id, q)).entries.map((x) => x.activity.id), q).toEqual([e]);
    }
    const r = await search(user.id, "ትምህ");
    expect(r.resources.map((x) => x.resource.id)).toEqual([n]);
    expect((await search(user.id, "ተደጋ")).entries[0].matches[0]).toMatchObject({ field: "learned", snippet: { match: "ተደጋጋሚነት" } });
    // The database splits words the same way, whatever its locale (the separators are translated first).
    const [{ v }] = await db.$queryRaw<{ v: string }[]>`SELECT cp_search_vector('ዓለም፡ትምህርት። ሰላም')::text AS v`;
    expect(v).toBe("'ሰላም':3 'ትምህርት':2 'ዓለም':1");
  });

  it("searches text read from files and the site of a link", async () => {
    const user = await createTestUser("a@example.com");
    const link = await createResource(user.id, ResourceFormSchema.parse({ type: "LINK", title: "Visual guide", url: "https://visualgo.net/en/recursion", author: "", description: "" }));
    if (!link.ok) throw new Error("setup");
    await db.resource.update({ where: { id: link.id }, data: { description: null } });
    expect((await search(user.id, "visualgo")).resources.map((x) => x.resource.id)).toEqual([link.id]);
  });

  it("applies the timeline filters to entries and leaves out Library entries and topics while they're on", async () => {
    const user = await createTestUser("a@example.com");
    const read = await entry(user.id, { type: "READ", title: "Recursion chapter" });
    await entry(user.id, { type: "PRACTICED", title: "Recursion drills" });
    await resource(user.id, { title: "Recursion note", description: "x" });
    const r = await search(user.id, "recursion", { type: "READ" });
    expect(r.filtered).toBe(true);
    expect(r.entries.map((e) => e.activity.id)).toEqual([read]);
    expect(r.resources).toEqual([]);
    expect(r.topics).toEqual([]);
  });

  it("authorization: never finds another student's entries, Library entries or topics", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const space = await createSpace(owner.id, SpaceSchema.parse({ title: "Secret space", description: "", icon: "code", color: "cobalt" }));
    if (!space.ok) throw new Error("setup");
    await addTopic(owner.id, { kind: "space", id: space.id }, TopicSchema.parse({ name: "Secret topic", parentId: "" }));
    await entry(owner.id, { title: "Secret entry" });
    await resource(owner.id, { title: "Secret note", description: "secret" });
    const r = await search(intruder.id, "secret");
    expect(r.entries).toEqual([]);
    expect(r.resources).toEqual([]);
    expect(r.topics).toEqual([]);
    expect((await search(owner.id, "secret")).entries).toHaveLength(1);
  });
});
