import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { PasteSchema } from "./schema";
import {
  addPastedAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  inboxCounts,
  linkCourse,
  listAnnouncements,
  markReadOnOpen,
  setCategory,
  setRead,
  setRelevance,
  setSaved,
  unlinkCourse,
} from "./service";

const paste = (o: Record<string, string> = {}) =>
  PasteSchema.parse({ text: "", sourceLabel: "", originalUrl: "", postedOn: "", ...o });
const view = (v: "for-me" | "review" | "all" | "saved", extra: object = {}) => ({ view: v, unread: false, ...extra });

async function added(p: ReturnType<typeof addPastedAnnouncement>) {
  const r = await p;
  if (!r.ok) throw new Error("setup failed");
  return r.data.id;
}

// A fourth-year Computer Science student taking CS401.
async function csStudent(email: string) {
  const user = await createTestUser(email);
  const institution = await db.institution.create({ data: { userId: user.id, name: "Addis Ababa University" } });
  await db.program.create({
    data: { userId: user.id, institutionId: institution.id, name: "Computer Science", department: "Computer Science", yearOfStudy: 4 },
  });
  const course = await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
  return { user, course };
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("inbox service", () => {
  it("stores the original untouched, with stated facts, reasons and the matched course", async () => {
    const { user, course } = await csStudent("a@example.com");
    const text = "CS401 assignment 2\nSubmit by 15 December 2026 on Moodle.";
    const id = await added(
      addPastedAnnouncement(user.id, paste({ text, sourceLabel: "CS Telegram channel", originalUrl: "https://t.me/cs/12", postedOn: "2026-12-10" })),
    );

    const a = await getAnnouncement(user.id, id);
    expect(a).toMatchObject({ title: "CS401 assignment 2", category: "ASSIGNMENT", relevance: "RELEVANT", relevanceSetBy: "SYSTEM" });
    expect(a!.publishedAt.toISOString().slice(0, 10)).toBe("2026-12-10");
    expect(a!.messages).toHaveLength(1);
    expect(a!.messages[0]).toMatchObject({ kind: "MANUAL", text, sourceLabel: "CS Telegram channel", originalUrl: "https://t.me/cs/12" });
    expect(a!.courses.map((c) => [c.course.id, c.setBy, c.reason])).toEqual([[course.id, "SYSTEM", "Mentions CS401, your course Distributed Systems"]]);
    expect(a!.facts.map((f) => [f.name, f.value, f.provenance, f.evidence])).toEqual(
      expect.arrayContaining([
        ["COURSE_CODE", "CS401", "STATED", "CS401"],
        ["DATE", "2026-12-15", "STATED", "15 December 2026"],
        ["CATEGORY", "ASSIGNMENT", "INFERRED", "assignment"],
      ]),
    );
    expect(a!.relevanceReasons).toEqual([{ kind: "match", text: "Mentions CS401, your course Distributed Systems" }]);
  });

  it("refuses the same text twice and points to the existing announcement", async () => {
    const { user } = await csStudent("a@example.com");
    const id = await added(addPastedAnnouncement(user.id, paste({ text: "Exam moved to Monday" })));
    expect(await addPastedAnnouncement(user.id, paste({ text: "  exam MOVED to\nmonday " }))).toEqual({
      ok: false,
      reason: "duplicate",
      existingId: id,
    });
    expect(await db.sourceMessage.count()).toBe(1);
  });

  it("sorts announcements into For me, Needs review and All, and never drops the others", async () => {
    const { user, course } = await csStudent("a@example.com");
    await added(addPastedAnnouncement(user.id, paste({ text: "CS401 lab moved", postedOn: "2026-12-09" })));
    await added(addPastedAnnouncement(user.id, paste({ text: "3rd year Accounting students: exam timetable", postedOn: "2026-12-08" })));
    await added(addPastedAnnouncement(user.id, paste({ text: "The library closes early", postedOn: "2026-12-07" })));

    const titles = async (f: object) => (await listAnnouncements(user.id, f as never)).map((a) => a.title);
    expect(await titles(view("for-me"))).toEqual(["CS401 lab moved"]);
    expect(await titles(view("review"))).toEqual(["The library closes early"]);
    expect(await titles(view("all"))).toEqual(["CS401 lab moved", "3rd year Accounting students: exam timetable", "The library closes early"]);
    expect(await titles(view("all", { course: course.id }))).toEqual(["CS401 lab moved"]);
    expect(await titles(view("all", { category: "EXAMINATION" }))).toEqual(["3rd year Accounting students: exam timetable"]);
    expect(await titles(view("all", { q: "LIBRARY" }))).toEqual(["The library closes early"]);
    expect(await inboxCounts(user.id)).toEqual({ forMeUnread: 1, review: 1, total: 3 });
  });

  it("keeps read, saved and the student's corrections", async () => {
    const { user, course } = await csStudent("a@example.com");
    const id = await added(addPastedAnnouncement(user.id, paste({ text: "The library closes early" })));
    const now = new Date("2026-12-11T10:00:00Z");

    await markReadOnOpen(user.id, id, now);
    await markReadOnOpen(user.id, id, new Date("2026-12-12T10:00:00Z"));
    expect((await getAnnouncement(user.id, id))!.readAt).toEqual(now);
    expect(await setRead(user.id, id, false)).toBe(true);
    expect(await setSaved(user.id, id, true)).toBe(true);
    expect((await listAnnouncements(user.id, view("saved"))).map((a) => a.id)).toEqual([id]);

    expect(await setRelevance(user.id, id, "RELEVANT")).toBe(true);
    expect(await setCategory(user.id, id, "ADMINISTRATIVE")).toBe(true);
    expect(await linkCourse(user.id, id, course.id)).toEqual({ ok: true });
    expect(await linkCourse(user.id, id, course.id)).toEqual({ ok: true });
    const a = await getAnnouncement(user.id, id);
    expect(a).toMatchObject({ relevance: "RELEVANT", relevanceSetBy: "USER", category: "ADMINISTRATIVE", categorySetBy: "USER", readAt: null });
    expect(a!.courses.map((c) => [c.courseId, c.setBy])).toEqual([[course.id, "USER"]]);
    // CoursePilot's own reasons stay visible next to the student's decision.
    expect(a!.relevanceReasons.length).toBeGreaterThan(0);

    expect(await unlinkCourse(user.id, id, course.id)).toBe(true);
    expect(await deleteAnnouncement(user.id, id)).toBe(true);
    expect(await db.sourceMessage.count()).toBe(0);
  });

  it("never reads or changes another user's announcements (cross-user authorization)", async () => {
    const alice = await csStudent("alice@example.com");
    const bob = await csStudent("bob@example.com");
    const bobs = await added(addPastedAnnouncement(bob.user.id, paste({ text: "CS401 exam on Friday" })));

    // Same text is not a "duplicate" across users: each student has their own copy.
    expect((await addPastedAnnouncement(alice.user.id, paste({ text: "CS401 exam on Friday" }))).ok).toBe(true);

    expect(await getAnnouncement(alice.user.id, bobs)).toBeNull();
    expect((await listAnnouncements(alice.user.id, view("all"))).map((a) => a.id)).not.toContain(bobs);
    expect(await setRead(alice.user.id, bobs, true)).toBe(false);
    expect(await setSaved(alice.user.id, bobs, true)).toBe(false);
    expect(await setRelevance(alice.user.id, bobs, "NOT_RELEVANT")).toBe(false);
    expect(await setCategory(alice.user.id, bobs, "EVENT")).toBe(false);
    expect(await linkCourse(alice.user.id, bobs, alice.course.id)).toEqual({ ok: false, reason: "not-found" });
    expect(await unlinkCourse(alice.user.id, bobs, bob.course.id)).toBe(false);
    expect(await deleteAnnouncement(alice.user.id, bobs)).toBe(false);
    await markReadOnOpen(alice.user.id, bobs);

    // Alice can't link Bob's course to her own announcement either.
    const alices = (await listAnnouncements(alice.user.id, view("all")))[0].id;
    expect(await linkCourse(alice.user.id, alices, bob.course.id)).toEqual({ ok: false, reason: "course-not-found" });

    expect(await getAnnouncement(bob.user.id, bobs)).toMatchObject({
      relevance: "RELEVANT",
      relevanceSetBy: "SYSTEM",
      category: "EXAMINATION",
      readAt: null,
      savedAt: null,
    });
    expect((await getAnnouncement(bob.user.id, bobs))!.courses).toHaveLength(1);
  });
});
