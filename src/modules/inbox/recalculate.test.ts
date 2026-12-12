import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { dropCourse } from "@/modules/courses/service";
import { PasteSchema } from "./schema";
import {
  addPastedAnnouncement,
  getAnnouncement,
  ingestMessage,
  linkCourse,
  listUnnoticedChanges,
  markChangesNoticed,
  recalculateRelevance,
  setRelevance,
  setSaved,
  unlinkCourse,
} from "./service";

const paste = (text: string) => PasteSchema.parse({ text, sourceLabel: "", originalUrl: "", postedOn: "" });

async function add(userId: string, text: string) {
  const r = await addPastedAnnouncement(userId, paste(text));
  if (!r.ok) throw new Error("setup failed");
  return r.data.id;
}

async function student(email: string) {
  const user = await createTestUser(email);
  const institution = await db.institution.create({ data: { userId: user.id, name: "Addis Ababa University" } });
  const program = await db.program.create({
    data: { userId: user.id, institutionId: institution.id, name: "Computer Science", department: "Computer Science", yearOfStudy: 3 },
  });
  return { user, program };
}

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("recalculateRelevance (ADR-032)", () => {
  it("re-sorts after a course is added, links it, and logs why", async () => {
    const { user } = await student("a@example.com");
    const id = await add(user.id, "CS401 quiz moved to Friday");
    expect((await getAnnouncement(user.id, id))!.relevance).toBe("NEEDS_REVIEW");

    const course = await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
    expect(await recalculateRelevance(user.id, "COURSES_CHANGED")).toEqual({ checked: 1, changed: 1 });

    const a = (await getAnnouncement(user.id, id))!;
    expect(a.relevance).toBe("RELEVANT");
    expect(a.courses.map((c) => [c.courseId, c.setBy])).toEqual([[course.id, "SYSTEM"]]);
    expect(a.relevanceChanges).toHaveLength(1);
    expect(a.relevanceChanges[0]).toMatchObject({ fromRelevance: "NEEDS_REVIEW", toRelevance: "RELEVANT", trigger: "COURSES_CHANGED", noticedAt: null });
    expect(a.relevanceChanges[0].reasons).toContainEqual({ kind: "match", text: "Mentions CS401, your course Distributed Systems" });

    // Nothing changed since: a second run logs nothing.
    expect(await recalculateRelevance(user.id, "COURSES_CHANGED")).toEqual({ checked: 1, changed: 0 });
  });

  it("after a drop: moves it, says so, keeps read, saved, the original and the course link", async () => {
    const { user } = await student("b@example.com");
    const course = await db.course.create({ data: { userId: user.id, title: "Numerical Analysis", code: "MATH302" } });
    const text = "MATH302 make-up quiz on Friday";
    const id = await add(user.id, text);
    await setSaved(user.id, id, true);
    await db.announcement.update({ where: { id }, data: { readAt: new Date("2026-12-01T10:00:00Z") } });

    await dropCourse(user.id, course.id, { on: new Date("2026-12-05T00:00:00Z"), note: null });
    await recalculateRelevance(user.id, "COURSES_CHANGED");

    const a = (await getAnnouncement(user.id, id))!;
    expect(a.relevance).toBe("NOT_RELEVANT");
    expect(a.relevanceReasons[0].text).toMatch(/^Mentions MATH302, Numerical Analysis, which you dropped on /);
    expect(a.savedAt).not.toBeNull();
    expect(a.readAt?.toISOString()).toBe("2026-12-01T10:00:00.000Z");
    expect(a.messages.map((m) => m.text)).toEqual([text]);
    expect(a.courses.map((c) => c.courseId)).toEqual([course.id]);
  });

  it("never overrides the student's own decision, but refreshes CoursePilot's reasons", async () => {
    const { user } = await student("c@example.com");
    const id = await add(user.id, "CS401 quiz moved to Friday");
    await setRelevance(user.id, id, "NOT_RELEVANT");
    await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });

    expect(await recalculateRelevance(user.id, "COURSES_CHANGED")).toMatchObject({ changed: 0 });
    const a = (await getAnnouncement(user.id, id))!;
    expect(a).toMatchObject({ relevance: "NOT_RELEVANT", relevanceSetBy: "USER" });
    expect(a.relevanceReasons).toContainEqual({ kind: "match", text: "Mentions CS401, your course Distributed Systems" });
    expect(a.relevanceChanges).toEqual([]);
  });

  it("doesn't link again a course the student unlinked", async () => {
    const { user } = await student("d@example.com");
    const course = await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
    const id = await add(user.id, "CS401 quiz moved to Friday");
    expect(await unlinkCourse(user.id, id, course.id)).toBe(true);

    await recalculateRelevance(user.id, "COURSES_CHANGED");
    expect((await getAnnouncement(user.id, id))!.courses).toEqual([]);

    // Linking it by hand again clears the memory.
    await linkCourse(user.id, id, course.id);
    expect((await db.announcement.findUnique({ where: { id } }))!.unlinkedCourseIds).toEqual([]);
  });

  it("keeps the source's own reason (Classroom) when re-sorting", async () => {
    const { user } = await student("e@example.com");
    const course = await db.course.create({ data: { userId: user.id, title: "Algorithms" } });
    const { id } = await ingestMessage(user.id, {
      kind: "GOOGLE_CLASSROOM",
      externalId: "post-1",
      sourceLabel: "Classroom",
      originalUrl: null,
      text: "Reading for next week",
      postedAt: null,
      sourceRelevance: { reason: "Posted in your Classroom course Algorithms", courseId: course.id },
    });
    await recalculateRelevance(user.id, "STUDIES_CHANGED");
    const a = (await getAnnouncement(user.id, id))!;
    expect(a.relevance).toBe("RELEVANT");
    expect(a.relevanceReasons[0]).toEqual({ kind: "match", text: "Posted in your Classroom course Algorithms" });
    expect(a.relevanceChanges).toEqual([]);
  });

  it("refreshes the stated facts for announcements added before new rules", async () => {
    const { user } = await student("f@example.com");
    const id = await add(user.id, "Semester II registration for Section B");
    await db.announcementFact.deleteMany({ where: { announcementId: id, name: { in: ["TERM", "COHORT"] } } });
    await recalculateRelevance(user.id, "TERMS_CHANGED");
    const names = (await getAnnouncement(user.id, id))!.facts.map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(["TERM", "COHORT"]));
  });

  it("lists unnoticed changes and hides them after 'Got it', keeping the history", async () => {
    const { user } = await student("g@example.com");
    const id = await add(user.id, "CS401 quiz moved to Friday");
    await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
    await recalculateRelevance(user.id, "COURSES_CHANGED");

    const notes = await listUnnoticedChanges(user.id);
    expect(notes.total).toBe(1);
    expect(notes.items[0].announcement).toEqual({ id, title: "CS401 quiz moved to Friday" });
    expect(await markChangesNoticed(user.id)).toBe(1);
    expect((await listUnnoticedChanges(user.id)).total).toBe(0);
    expect((await getAnnouncement(user.id, id))!.relevanceChanges).toHaveLength(1);
  });

  it("only touches the student's own announcements and changes (cross-user)", async () => {
    const { user: alice } = await student("alice@example.com");
    const { user: bob } = await student("bob@example.com");
    const aliceItem = await add(alice.id, "CS401 quiz moved to Friday");
    const bobItem = await add(bob.id, "CS401 quiz moved to Friday");
    // Bob adds CS401; only Bob's inbox is re-sorted.
    await db.course.create({ data: { userId: bob.id, title: "Distributed Systems", code: "CS401" } });
    expect(await recalculateRelevance(bob.id, "COURSES_CHANGED")).toEqual({ checked: 1, changed: 1 });
    expect((await getAnnouncement(alice.id, aliceItem))!.relevance).toBe("NEEDS_REVIEW");
    expect((await getAnnouncement(bob.id, bobItem))!.relevance).toBe("RELEVANT");

    // Alice can't see or dismiss Bob's notes.
    expect((await listUnnoticedChanges(alice.id)).total).toBe(0);
    expect(await markChangesNoticed(alice.id)).toBe(0);
    expect((await listUnnoticedChanges(bob.id)).total).toBe(1);
    // A recalculation for Alice never links Bob's course.
    await recalculateRelevance(alice.id, "COURSES_CHANGED");
    expect((await getAnnouncement(alice.id, aliceItem))!.courses).toEqual([]);
  });
});
