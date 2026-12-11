import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { CLASSROOM_SCOPES, GoogleProblem, type GoogleAnnouncement, type GoogleApi, type GoogleCourseWork } from "./google";

// env() is read once and cached, so the Google settings are set before any import runs.
vi.hoisted(() => {
  process.env.GOOGLE_CLIENT_ID = "1234-test.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
});

const { disconnectClassroom, finishConnect, getClassroomState, guessCourse, startConnect, syncClassroom, syncStaleClassroom, updateClassroomCourse, dueInstant } = await import("./service");

const NOW = new Date("2026-12-11T09:00:00Z");

function fakeGoogle(overrides: Partial<GoogleApi> = {}) {
  const announcements: Record<string, GoogleAnnouncement[]> = {
    c1: [
      { id: "a1", text: "Lab 4 is cancelled this week.", creationTime: "2026-12-10T08:00:00Z", alternateLink: "https://classroom.google.com/c/c1/p/a1" },
      { id: "a0", text: "Welcome to the course!", creationTime: "2026-09-01T08:00:00Z" }, // older than 30 days
    ],
    c2: [{ id: "b1", text: "Choir practice on Friday", creationTime: "2026-12-10T08:00:00Z" }],
  };
  const work: Record<string, GoogleCourseWork[]> = {
    c1: [
      {
        id: "w1",
        title: "Lab report 4",
        description: "Upload one PDF.",
        workType: "ASSIGNMENT",
        creationTime: "2026-12-01T08:00:00Z",
        dueDate: { year: 2026, month: 12, day: 15 },
        dueTime: { hours: 20, minutes: 59 },
        materials: [{ driveFile: { driveFile: { title: "CS401_Lab4_Instructions.pdf" } } }],
      },
      { id: "w0", title: "Lab report 1", workType: "ASSIGNMENT", creationTime: "2026-10-01T08:00:00Z", dueDate: { year: 2026, month: 10, day: 10 }, dueTime: { hours: 20 } },
    ],
    c2: [],
  };
  const api: GoogleApi = {
    exchangeCode: vi.fn(async () => ({ refreshToken: "refresh-secret-1", scopes: [...CLASSROOM_SCOPES], email: "student@example.edu" })),
    accessToken: vi.fn(async () => "access-1"),
    listCourses: vi.fn(async () => [
      { id: "c1", name: "CS401 Distributed Systems", section: "Section A" },
      { id: "c2", name: "Choir", section: undefined },
    ]),
    listAnnouncements: vi.fn(async (_t: string, id: string) => announcements[id] ?? []),
    listCourseWork: vi.fn(async (_t: string, id: string) => work[id] ?? []),
    revoke: vi.fn(async () => undefined),
    ...overrides,
  };
  return api;
}

beforeEach(async () => {
  await resetDatabase();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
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

async function connect(userId: string, api: GoogleApi) {
  const url = new URL(await startConnect(userId));
  return finishConnect(userId, { state: url.searchParams.get("state"), code: "code-1", error: null }, api);
}

describe("connecting Google Classroom", () => {
  it("asks Google for read-only access with PKCE, and stores the refresh token encrypted", async () => {
    const { user } = await student("a@example.com");
    const url = new URL(await startConnect(user.id));
    expect(url.searchParams.get("scope")).toBe(CLASSROOM_SCOPES.join(" "));
    expect(url.searchParams.get("scope")).not.toMatch(/classroom\.(courses|announcements|coursework\.me)(?!\.readonly)\b/);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/google/callback");

    const api = fakeGoogle();
    expect(await finishConnect(user.id, { state: url.searchParams.get("state"), code: "code-1", error: null }, api)).toEqual({ outcome: "connected" });
    const row = await db.googleConnection.findUniqueOrThrow({ where: { userId: user.id } });
    expect(row.googleEmail).toBe("student@example.edu");
    expect(row.refreshTokenEncrypted).not.toContain("refresh-secret-1");
    // The verifier sent to Google matches the challenge in the URL.
    const verifier = vi.mocked(api.exchangeCode).mock.calls[0][1];
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(url.searchParams.get("code_challenge"));
  });

  it("uses each state once, only for the user who started it, and only for 10 minutes", async () => {
    const alice = await student("alice@example.com");
    const bob = await student("bob@example.com");
    const state = new URL(await startConnect(alice.user.id)).searchParams.get("state");
    const api = fakeGoogle();
    // Bob can't finish Alice's sign-in (e.g. a link sent to him).
    expect(await finishConnect(bob.user.id, { state, code: "c", error: null }, api)).toEqual({ outcome: "expired" });
    expect(await finishConnect(alice.user.id, { state, code: "c", error: null }, api)).toEqual({ outcome: "connected" });
    expect(await finishConnect(alice.user.id, { state, code: "c", error: null }, api)).toEqual({ outcome: "expired" });

    const late = new URL(await startConnect(bob.user.id)).searchParams.get("state");
    vi.setSystemTime(new Date(NOW.getTime() + 11 * 60_000));
    expect(await finishConnect(bob.user.id, { state: late, code: "c", error: null }, api)).toEqual({ outcome: "expired" });
    expect(await db.googleConnection.count({ where: { userId: bob.user.id } })).toBe(0);
  });

  it("refuses and revokes when the student unticked a permission, and reports a denial", async () => {
    const { user } = await student("a@example.com");
    const partial = fakeGoogle({ exchangeCode: vi.fn(async () => ({ refreshToken: "r", scopes: ["openid", "email"], email: "x@example.com" })) });
    expect(await connect(user.id, partial)).toEqual({ outcome: "missing-scopes" });
    expect(partial.revoke).toHaveBeenCalledWith("r");
    const state = new URL(await startConnect(user.id)).searchParams.get("state");
    expect(await finishConnect(user.id, { state, code: null, error: "access_denied" }, fakeGoogle())).toEqual({ outcome: "denied" });
    expect(await db.googleConnection.count()).toBe(0);
  });
});

describe("syncing Google Classroom", () => {
  it("imports recent announcements and upcoming coursework, linked to the right course, with suggestions", async () => {
    const { user, course } = await student("a@example.com");
    await connect(user.id, fakeGoogle());

    const state = await getClassroomState(user.id);
    // Sorted here because the database's text order depends on its collation.
    expect(state?.courses.map((c) => [c.name, c.courseId]).sort()).toEqual([
      ["CS401 Distributed Systems", course.id], // linked by code
      ["Choir", null],
    ]);

    const items = await db.announcement.findMany({ where: { userId: user.id }, include: { messages: true, courses: true, suggestions: true }, orderBy: { title: "asc" } });
    expect(items.map((i) => i.title)).toEqual(["Choir practice on Friday", "Lab 4 is cancelled this week.", "Lab report 4"]);
    // Everything from the student's own Classroom courses is for them.
    expect(items.every((i) => i.relevance === "RELEVANT")).toBe(true);

    const lab = items[2];
    expect(lab.messages[0]).toMatchObject({ kind: "GOOGLE_CLASSROOM", sourceLabel: "Google Classroom · CS401 Distributed Systems" });
    expect(lab.messages[0].text).toBe("Lab report 4\nAssignment in CS401 Distributed Systems\nDue: 15 December 2026, 23:59\n\nUpload one PDF.");
    expect(lab.messages[0].attachments).toEqual([{ kind: "drive-file", fileName: "CS401_Lab4_Instructions.pdf", mimeType: null, sizeBytes: null }]);
    expect(lab.courses.map((c) => c.courseId)).toEqual([course.id]);
    expect(lab.suggestions[0].payload).toMatchObject({ date: "2026-12-15", time: "23:59", courseId: course.id });
    expect(items[1].messages[0].originalUrl).toBe("https://classroom.google.com/c/c1/p/a1");
    expect(items[0].courses).toEqual([]); // Choir isn't linked to a CoursePilot course
  });

  it("skips excluded courses, doesn't import twice, and only re-reads when stale", async () => {
    const { user } = await student("a@example.com");
    const api = fakeGoogle();
    await connect(user.id, api);
    expect(await syncClassroom(user.id, api)).toEqual({ ok: true, data: { added: 0, courses: 2 } });

    const choir = (await getClassroomState(user.id))!.courses.find((c) => c.name === "Choir")!;
    expect(await updateClassroomCourse(user.id, { id: choir.id, included: false, courseId: null })).toBe(true);
    vi.mocked(api.listAnnouncements).mockClear();
    await syncClassroom(user.id, api);
    expect(vi.mocked(api.listAnnouncements).mock.calls.map((c) => c[1])).toEqual(["c1"]);

    vi.mocked(api.accessToken).mockClear();
    expect(await syncStaleClassroom(user.id, new Date(NOW.getTime() + 60 * 60_000), api)).toBe(false);
    expect(await syncStaleClassroom(user.id, new Date(NOW.getTime() + 4 * 60 * 60_000), api)).toBe(true);
    expect(api.accessToken).toHaveBeenCalledTimes(1);
  });

  it("records a problem from Google so Settings can explain it", async () => {
    const { user } = await student("a@example.com");
    await connect(user.id, fakeGoogle());
    const blocked = fakeGoogle({
      listCourses: vi.fn(async () => {
        throw new GoogleProblem("Google refused access to Classroom.");
      }),
    });
    expect(await syncClassroom(user.id, blocked)).toEqual({ ok: false, error: "Google refused access to Classroom." });
    expect((await getClassroomState(user.id))?.lastError).toBe("Google refused access to Classroom.");
  });

  it("disconnecting revokes access at Google and keeps the imported items", async () => {
    const { user } = await student("a@example.com");
    const api = fakeGoogle();
    await connect(user.id, api);
    expect(await disconnectClassroom(user.id, api)).toBe(true);
    expect(api.revoke).toHaveBeenCalledWith("refresh-secret-1");
    expect(await db.googleConnection.count()).toBe(0);
    expect(await db.classroomCourse.count()).toBe(0);
    expect(await db.announcement.count({ where: { userId: user.id } })).toBe(3);
  });

  it("never lets one student see, change, sync or disconnect another student's Classroom (cross-user)", async () => {
    const alice = await student("alice@example.com");
    const bob = await student("bob@example.com");
    const api = fakeGoogle();
    await connect(bob.user.id, api);
    const bobsCourse = (await getClassroomState(bob.user.id))!.courses[0];

    expect(await getClassroomState(alice.user.id)).toBeNull();
    expect(await updateClassroomCourse(alice.user.id, { id: bobsCourse.id, included: false, courseId: null })).toBe(false);
    expect(await syncClassroom(alice.user.id, api)).toEqual({ ok: false, error: "Google Classroom isn't connected." });
    expect(await disconnectClassroom(alice.user.id, api)).toBe(false);

    // Bob can't link his Classroom course to Alice's CoursePilot course.
    expect(await updateClassroomCourse(bob.user.id, { id: bobsCourse.id, included: true, courseId: alice.course.id })).toBe(false);
    expect((await db.classroomCourse.findUniqueOrThrow({ where: { id: bobsCourse.id } })).included).toBe(true);
    expect(await db.googleConnection.count({ where: { userId: bob.user.id } })).toBe(1);
    expect(await db.announcement.count({ where: { userId: alice.user.id } })).toBe(0);
  });
});

describe("helpers", () => {
  it("links a Classroom course only when exactly one course matches", () => {
    const own = [
      { id: "1", title: "Distributed Systems", code: "CS401" },
      { id: "2", title: "Databases", code: "CS-302" },
    ];
    expect(guessCourse("Distributed Sys", "CS 401 - A", own)).toBe("1");
    expect(guessCourse("Databases", undefined, own)).toBe("2");
    expect(guessCourse("Choir", undefined, own)).toBeNull();
  });

  it("reads Classroom due times, where Google leaves out zero values", () => {
    const base = { id: "w", title: "x", creationTime: "2026-12-01T00:00:00Z", dueDate: { year: 2026, month: 12, day: 15 } };
    expect(dueInstant({ ...base, dueTime: {} })?.toISOString()).toBe("2026-12-15T00:00:00.000Z");
    expect(dueInstant({ ...base, dueTime: { hours: 9 } })?.toISOString()).toBe("2026-12-15T09:00:00.000Z");
    expect(dueInstant({ ...base })?.toISOString()).toBe("2026-12-15T23:59:00.000Z");
    expect(dueInstant({ id: "w", title: "x", creationTime: "2026-12-01T00:00:00Z" })).toBeNull();
  });
});
