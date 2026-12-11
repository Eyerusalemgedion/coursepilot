import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { FetchProblem } from "./fetch";
import { addFeed, listFeeds, removeFeed, syncFeed, syncStaleFeeds } from "./service";

const ics = readFileSync(path.resolve(__dirname, "../../../tests/fixtures/moodle-calendar.ics"), "utf8");
const URL_ = "https://moodle.example.edu/calendar/export_execute.php?userid=7&authtoken=secret-token-123&preset_what=all";
const serve = (text: string) => vi.fn(async () => text);

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T09:00:00Z"));
});
afterAll(async () => {
  vi.useRealTimers();
  await db.$disconnect();
});

async function student(email: string) {
  const user = await createTestUser(email);
  await db.profile.create({ data: { userId: user.id, timezone: "Africa/Addis_Ababa" } });
  const course = await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
  return { user, course };
}

describe("calendar feeds", () => {
  it("adds a Moodle link, stores it encrypted, and puts upcoming deadlines in the inbox with suggestions", async () => {
    const { user, course } = await student("a@example.com");
    const fetchText = serve(ics);
    const r = await addFeed(user.id, URL_, fetchText);
    expect(r).toMatchObject({ ok: true, data: { label: "moodle.example.edu", added: 3, upcoming: 3 } });
    expect(fetchText).toHaveBeenCalledWith(URL_);

    const row = await db.calendarFeed.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.isMoodle).toBe(true);
    expect(row.urlEncrypted).not.toContain("secret-token-123");
    expect(JSON.stringify(await listFeeds(user.id))).not.toContain("secret-token-123");

    // The past "Assignment 1" (1 November) is skipped.
    const items = await db.announcement.findMany({ where: { userId: user.id }, include: { messages: true, courses: true, suggestions: true }, orderBy: { title: "asc" } });
    expect(items.map((i) => i.title)).toEqual(["Department orientation day", "Lab report 3 is due", "Quiz 2 closes"]);

    const lab = items[1];
    expect(lab.messages[0]).toMatchObject({ kind: "CALENDAR_FEED", sourceLabel: "Moodle calendar (moodle.example.edu)" });
    // 20:59 UTC is 23:59 in Addis Ababa, written the way the inbox rules read it.
    expect(lab.messages[0].text).toContain("Date: 15 December 2026, 23:59");
    expect(lab.relevance).toBe("RELEVANT");
    expect(lab.courses.map((c) => c.courseId)).toEqual([course.id]);
    expect(lab.suggestions[0]).toMatchObject({ kind: "ADD_ASSIGNMENT", status: "PROPOSED" });
    expect(lab.suggestions[0].payload).toMatchObject({ date: "2026-12-15", time: "23:59", courseId: course.id });
  });

  it("doesn't add the same events twice, and brings in a moved deadline as a new item", async () => {
    const { user } = await student("a@example.com");
    const first = await addFeed(user.id, URL_, serve(ics));
    if (!first.ok) throw new Error(first.error);
    expect(await syncFeed(user.id, first.data.id, serve(ics))).toEqual({ ok: true, data: { added: 0, upcoming: 3 } });

    const moved = ics.replace("DTSTART:20261215T205900Z", "DTSTART:20261218T205900Z");
    expect(await syncFeed(user.id, first.data.id, serve(moved))).toEqual({ ok: true, data: { added: 1, upcoming: 3 } });
    expect(await db.announcement.count({ where: { userId: user.id } })).toBe(4);
  });

  it("refuses the same link twice, and saves nothing when the link doesn't give a calendar", async () => {
    const { user } = await student("a@example.com");
    expect((await addFeed(user.id, URL_, serve(ics))).ok).toBe(true);
    expect(await addFeed(user.id, URL_, serve(ics))).toEqual({ ok: false, error: "You already added this calendar link." });

    const other = "https://moodle.example.edu/login/index.php";
    expect(await addFeed(user.id, other, serve("<html>Log in</html>"))).toMatchObject({ ok: false, error: expect.stringContaining("didn't return a calendar") });
    const refused = vi.fn(async () => {
      throw new FetchProblem("moodle.example.edu refused the link (403).");
    });
    expect(await addFeed(user.id, other, refused)).toEqual({ ok: false, error: "moodle.example.edu refused the link (403)." });
    expect(await db.calendarFeed.count()).toBe(1);
  });

  it("records a failed check so Settings can explain it, and clears it after a good one", async () => {
    const { user } = await student("a@example.com");
    const added = await addFeed(user.id, URL_, serve(ics));
    if (!added.ok) throw new Error(added.error);
    const down = vi.fn(async () => {
      throw new FetchProblem("Couldn't reach moodle.example.edu. Try again later.");
    });
    expect((await syncFeed(user.id, added.data.id, down)).ok).toBe(false);
    expect((await db.calendarFeed.findUniqueOrThrow({ where: { id: added.data.id } })).lastError).toContain("Couldn't reach");
    await syncFeed(user.id, added.data.id, serve(ics));
    expect((await db.calendarFeed.findUniqueOrThrow({ where: { id: added.data.id } })).lastError).toBeNull();
  });

  it("re-reads only feeds older than 6 hours", async () => {
    const { user } = await student("a@example.com");
    await addFeed(user.id, URL_, serve(ics));
    const fetchText = serve(ics);
    expect(await syncStaleFeeds(user.id, new Date("2026-12-11T12:00:00Z"), fetchText)).toBe(0);
    expect(await syncStaleFeeds(user.id, new Date("2026-12-11T15:30:00Z"), fetchText)).toBe(1);
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it("never lets one student see, check or remove another student's calendar (cross-user)", async () => {
    const alice = await student("alice@example.com");
    const bob = await student("bob@example.com");
    const bobs = await addFeed(bob.user.id, URL_, serve(ics));
    if (!bobs.ok) throw new Error(bobs.error);

    expect(await listFeeds(alice.user.id)).toEqual([]);
    const fetchText = serve(ics);
    expect(await syncFeed(alice.user.id, bobs.data.id, fetchText)).toEqual({ ok: false, error: "That calendar link doesn't exist." });
    expect(fetchText).not.toHaveBeenCalled();
    expect(await removeFeed(alice.user.id, bobs.data.id)).toBe(false);
    expect(await syncStaleFeeds(alice.user.id, new Date("2027-01-01T00:00:00Z"), fetchText)).toBe(0);

    // Alice may add the same link (each student's copy is separate) and gets her own inbox items.
    expect((await addFeed(alice.user.id, URL_, serve(ics))).ok).toBe(true);
    expect(await db.announcement.count({ where: { userId: alice.user.id } })).toBe(3);
    expect(await db.calendarFeed.count({ where: { userId: bob.user.id } })).toBe(1);
    expect(await removeFeed(bob.user.id, bobs.data.id)).toBe(true);
  });
});
