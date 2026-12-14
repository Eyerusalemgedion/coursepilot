import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { activityFormSchema } from "@/modules/journal/schema";
import { createActivity, entriesUsingResource, getActivity } from "@/modules/journal/service";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { ResourceFormSchema } from "./schema";
import { createResource, getResource } from "./service";

// H4: notes are Markdown, may be long, and can be written from a journal entry.
beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const now = new Date("2026-12-13T17:00:00Z");
const note = (description: string, title = "Recursion notes") => ResourceFormSchema.safeParse({ type: "NOTE", title, url: "", author: "", description });

async function newEntry(userId: string, title = "Recursion exercises") {
  const parsed = activityFormSchema("Africa/Addis_Ababa", now).parse({
    type: "PRACTICED", title, description: "", date: "2026-12-13", time: "", durationMinutes: "", courseId: "", learningSpaceId: "",
    learned: "", practiced: "", confusedBy: "", nextSteps: "", topicIds: [], resourceIds: [], understanding: {},
  });
  const r = await createActivity(userId, parsed, now);
  if (!r.ok) throw new Error("setup");
  return r.id;
}

describe("note rules", () => {
  it("allows 50,000 characters for a note and keeps 5,000 for other descriptions", () => {
    expect(note("x".repeat(50_000)).success).toBe(true);
    expect(note("x".repeat(50_001)).success).toBe(false);
    const link = (d: string) => ResourceFormSchema.safeParse({ type: "LINK", title: "", url: "https://example.com", author: "", description: d });
    expect(link("x".repeat(5000)).success).toBe(true);
    const tooLong = link("x".repeat(5001));
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) expect(tooLong.error.issues[0].path).toEqual(["description"]);
  });

  it("stores Markdown and Amharic exactly as typed", async () => {
    const user = await createTestUser("a@example.com");
    const md = "# ተደጋጋሚነት\n\n- **መነሻ** ሁኔታ፡ n = 0።\n- `fact(n)`\n\n<script>alert(1)</script>";
    const parsed = note(md);
    if (!parsed.success) throw new Error("setup");
    const r = await createResource(user.id, parsed.data);
    if (!r.ok) throw new Error("setup");
    expect((await getResource(user.id, r.id))!.description).toBe(md);
  });
});

describe("notes written from a journal entry", () => {
  it("attaches the new note to the entry, and the entry shows on the note's page", async () => {
    const user = await createTestUser("a@example.com");
    const entryId = await newEntry(user.id);
    const parsed = note("Base case first.");
    if (!parsed.success) throw new Error("setup");
    const r = await createResource(user.id, parsed.data, [], { activityId: entryId });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((await getActivity(user.id, entryId))!.resources.map((x) => x.resource.id)).toEqual([r.id]);
    expect((await entriesUsingResource(user.id, r.id)).map((e) => e.id)).toEqual([entryId]);
  });

  it("authorization: never attaches a note to another student's entry or lists their entries", async () => {
    const owner = await createTestUser("owner@example.com");
    const intruder = await createTestUser("intruder@example.com");
    const ownerEntry = await newEntry(owner.id, "Private study");
    const parsed = note("Sneaky.");
    if (!parsed.success) throw new Error("setup");

    expect(await createResource(intruder.id, parsed.data, [], { activityId: ownerEntry })).toEqual({ ok: false, reason: "target-not-found" });
    // Nothing was saved, not even the note on its own.
    expect(await db.resource.count({ where: { userId: intruder.id } })).toBe(0);
    expect(await db.activityResource.count()).toBe(0);

    const own = await createResource(owner.id, parsed.data, [], { activityId: ownerEntry });
    if (!own.ok) throw new Error("setup");
    expect(await entriesUsingResource(intruder.id, own.id)).toEqual([]);
  });
});
