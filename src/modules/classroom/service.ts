import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { formatStatedDate } from "@/lib/dates";
import { normalizeCourseCode } from "@/lib/inbox/extract";
import { ingestMessage, type AttachmentInfo } from "@/modules/inbox/service";
import { getProfile } from "@/modules/profile/service";
import { db } from "@/server/db";
import { googleConfig } from "@/server/env";
import { decryptSecret, encryptSecret } from "@/server/secrets";
import {
  authorizationUrl,
  CLASSROOM_SCOPES,
  GoogleProblem,
  googleApi,
  type GoogleAnnouncement,
  type GoogleApi,
  type GoogleCourseWork,
  type MaterialInfo,
} from "./google";

// Google Classroom (ADR-027). Read-only: CoursePilot lists the student's
// active courses, then imports recent announcements and their coursework into
// the Inbox through ingestMessage. Ownership: every query filters by userId.

const STATE_MINUTES = 10;
/** Classroom is re-read in the background when older than this (see syncStaleClassroom). */
export const STALE_AFTER_MS = 3 * 60 * 60 * 1000;
/** Only announcements and undated coursework from the last 30 days are imported, so connecting doesn't flood the inbox. */
const RECENT_DAYS = 30;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const base64url = (b: Buffer) => b.toString("base64url");

function defaultApi(): GoogleApi {
  const cfg = googleConfig();
  if (!cfg) throw new GoogleProblem("Google Classroom isn't set up on this CoursePilot server.");
  return googleApi(cfg);
}

// ---- Connecting ---------------------------------------------------------------

/** Where to send the student to approve read-only Classroom access. */
export async function startConnect(userId: string): Promise<string> {
  const cfg = googleConfig();
  if (!cfg) throw new GoogleProblem("Google Classroom isn't set up on this CoursePilot server.");
  const state = base64url(randomBytes(32));
  // PKCE: Google only accepts the code together with this verifier, so a stolen code is useless.
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  await db.googleOAuthState.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  await db.googleOAuthState.create({
    data: { userId, stateHash: sha256(state), codeVerifierEncrypted: encryptSecret(verifier), expiresAt: new Date(Date.now() + STATE_MINUTES * 60_000) },
  });
  return authorizationUrl(cfg, state, challenge);
}

export type ConnectOutcome = "connected" | "denied" | "expired" | "missing-scopes" | "failed";

/**
 * Handles Google's redirect back. The state must have been created for this
 * same signed-in user in the last 10 minutes, and is used once.
 */
export async function finishConnect(
  userId: string,
  params: { state: string | null; code: string | null; error: string | null },
  api: GoogleApi = defaultApi(),
): Promise<{ outcome: ConnectOutcome; detail?: string }> {
  if (!params.state) return { outcome: "expired" };
  const row = await db.googleOAuthState.findFirst({ where: { stateHash: sha256(params.state), userId } });
  if (!row) return { outcome: "expired" };
  await db.googleOAuthState.delete({ where: { id: row.id } });
  if (row.expiresAt < new Date()) return { outcome: "expired" };
  if (params.error) return { outcome: params.error === "access_denied" ? "denied" : "failed" };
  const verifier = decryptSecret(row.codeVerifierEncrypted);
  if (!params.code || !verifier) return { outcome: "failed" };

  let granted;
  try {
    granted = await api.exchangeCode(params.code, verifier);
  } catch (error) {
    return { outcome: "failed", detail: error instanceof GoogleProblem ? error.reason : undefined };
  }
  // Google lets people untick individual permissions on the consent screen.
  const needed = CLASSROOM_SCOPES.filter((s) => s.startsWith("https://"));
  if (!needed.every((s) => granted.scopes.includes(s))) {
    await api.revoke(granted.refreshToken);
    return { outcome: "missing-scopes" };
  }
  const data = { googleEmail: granted.email || "your Google account", refreshTokenEncrypted: encryptSecret(granted.refreshToken), scopes: granted.scopes.join(" "), lastError: null };
  await db.googleConnection.upsert({ where: { userId }, create: { userId, ...data }, update: { ...data, connectedAt: new Date() } });
  await syncClassroom(userId, api).catch((error) => console.error("First Classroom sync failed", error));
  return { outcome: "connected" };
}

export async function disconnectClassroom(userId: string, api?: GoogleApi): Promise<boolean> {
  const connection = await db.googleConnection.findUnique({ where: { userId } });
  if (!connection) return false;
  const token = decryptSecret(connection.refreshTokenEncrypted);
  if (token) {
    try {
      await (api ?? defaultApi()).revoke(token);
    } catch {
      // Revoking is best effort; the student can also remove access at myaccount.google.com.
    }
  }
  // Inbox items already imported stay: they are the student's now.
  const { count } = await db.googleConnection.deleteMany({ where: { userId } });
  return count === 1;
}

// ---- Reading what's connected -------------------------------------------------

export async function getClassroomState(userId: string) {
  return db.googleConnection.findUnique({
    where: { userId },
    select: {
      googleEmail: true,
      lastSyncAt: true,
      lastError: true,
      lastAddedCount: true,
      courses: { select: { id: true, name: true, section: true, included: true, courseId: true }, orderBy: { name: "asc" } },
    },
  });
}

/** Include or leave out a Classroom course, and say which CoursePilot course it is. */
export async function updateClassroomCourse(userId: string, input: { id: string; included: boolean; courseId: string | null }): Promise<boolean> {
  if (input.courseId) {
    const own = await db.course.findFirst({ where: { id: input.courseId, userId }, select: { id: true } });
    if (!own) return false;
  }
  const { count } = await db.classroomCourse.updateMany({ where: { id: input.id, userId }, data: { included: input.included, courseId: input.courseId } });
  return count === 1;
}

// ---- Syncing ------------------------------------------------------------------

export type SyncResult = { ok: true; data: { added: number; courses: number } } | { ok: false; error: string };

export async function syncClassroom(userId: string, api?: GoogleApi): Promise<SyncResult> {
  const connection = await db.googleConnection.findUnique({ where: { userId } });
  if (!connection) return { ok: false, error: "Google Classroom isn't connected." };
  try {
    const result = await runSync(userId, connection.id, connection.refreshTokenEncrypted, api ?? defaultApi());
    await db.googleConnection.updateMany({
      where: { id: connection.id, userId },
      data: { lastSyncAt: new Date(), lastSuccessAt: new Date(), lastError: null, lastAddedCount: result.added },
    });
    return { ok: true, data: result };
  } catch (error) {
    const message = error instanceof GoogleProblem ? error.reason : "Couldn't read Google Classroom. Try again later.";
    if (!(error instanceof GoogleProblem)) console.error("Classroom sync failed", error);
    await db.googleConnection.updateMany({ where: { id: connection.id, userId }, data: { lastSyncAt: new Date(), lastError: message } });
    return { ok: false, error: message };
  }
}

/** Re-reads Classroom if the last check is older than STALE_AFTER_MS. Never throws. */
export async function syncStaleClassroom(userId: string, now = new Date(), api?: GoogleApi): Promise<boolean> {
  const stale = await db.googleConnection.findFirst({
    where: { userId, OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) } }] },
    select: { id: true },
  });
  if (!stale) return false;
  try {
    await syncClassroom(userId, api);
  } catch (error) {
    console.error("Classroom sync failed", error);
  }
  return true;
}

async function runSync(userId: string, connectionId: string, refreshTokenEncrypted: string, api: GoogleApi) {
  const refreshToken = decryptSecret(refreshTokenEncrypted);
  if (!refreshToken) throw new GoogleProblem("CoursePilot can no longer read the saved Google access (the server's key changed). Connect Google Classroom again.", true);
  const accessToken = await api.accessToken(refreshToken);
  const { timezone } = await getProfile(userId);

  const googleCourses = await api.listCourses(accessToken);
  const ownCourses = await db.course.findMany({ where: { userId, status: "ACTIVE" }, select: { id: true, title: true, code: true } });
  for (const gc of googleCourses) {
    const existing = await db.classroomCourse.findUnique({ where: { userId_googleCourseId: { userId, googleCourseId: gc.id } } });
    if (existing) {
      await db.classroomCourse.updateMany({ where: { id: existing.id, userId }, data: { name: gc.name.slice(0, 200), section: gc.section?.slice(0, 200) ?? null } });
    } else {
      await db.classroomCourse.create({
        data: { userId, connectionId, googleCourseId: gc.id, name: gc.name.slice(0, 200), section: gc.section?.slice(0, 200) ?? null, courseId: guessCourse(gc.name, gc.section, ownCourses) },
      });
    }
  }

  const included = await db.classroomCourse.findMany({
    where: { userId, connectionId, included: true, googleCourseId: { in: googleCourses.map((c) => c.id) } },
  });
  let added = 0;
  const since = Date.now() - RECENT_DAYS * 86_400_000;
  for (const course of included) {
    const source = { sourceLabel: `Google Classroom · ${course.name}`.slice(0, 200), sourceRelevance: { reason: `Posted in your Google Classroom course “${course.name}”`, courseId: course.courseId } };
    for (const a of await api.listAnnouncements(accessToken, course.googleCourseId)) {
      if (Date.parse(a.creationTime) < since) continue;
      if (await ingest(userId, { ...source, ...announcementMessage(a) })) added++;
    }
    for (const w of await api.listCourseWork(accessToken, course.googleCourseId)) {
      const due = dueInstant(w);
      if (due ? due.getTime() < Date.now() - 86_400_000 : Date.parse(w.creationTime) < since) continue;
      if (await ingest(userId, { ...source, ...courseWorkMessage(w, course.name, due, timezone) })) added++;
    }
  }
  return { added, courses: included.length };
}

/** Links a Classroom course to the student's course when its code or exact title appears in the name. */
export function guessCourse(name: string, section: string | undefined, own: { id: string; title: string; code: string | null }[]): string | null {
  const text = `${name} ${section ?? ""}`;
  const squashed = normalizeCourseCode(text.replace(/[^A-Za-z0-9]/g, ""));
  const hits = own.filter(
    (c) => (c.code && squashed.includes(normalizeCourseCode(c.code))) || c.title.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  return hits.length === 1 ? hits[0].id : null;
}

type Message = { externalId: string; originalUrl: string | null; text: string; postedAt: Date | null; attachments: AttachmentInfo[] };

async function ingest(userId: string, msg: Message & { sourceLabel: string; sourceRelevance: { reason: string; courseId: string | null } }) {
  if (!msg.text.trim() && msg.attachments.length === 0) return false;
  try {
    const r = await ingestMessage(userId, { kind: "GOOGLE_CLASSROOM", ...msg });
    return r.status === "added";
  } catch (error) {
    // Two syncs at the same moment can race on the same item; the other one stored it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

function attachmentsOf(materials: MaterialInfo[] | undefined): AttachmentInfo[] {
  return (materials ?? []).flatMap((m) => {
    if (m.driveFile?.driveFile?.title) return [{ kind: "drive-file", fileName: m.driveFile.driveFile.title, mimeType: null, sizeBytes: null }];
    if (m.link?.title || m.link?.url) return [{ kind: "link", fileName: m.link.title ?? m.link.url ?? null, mimeType: null, sizeBytes: null }];
    if (m.youtubeVideo?.title) return [{ kind: "video", fileName: m.youtubeVideo.title, mimeType: null, sizeBytes: null }];
    if (m.form?.title) return [{ kind: "form", fileName: m.form.title, mimeType: null, sizeBytes: null }];
    return [];
  });
}

const safeUrl = (u: string | undefined) => (u && /^https:\/\//.test(u) ? u : null);

export function announcementMessage(a: GoogleAnnouncement): Message {
  return {
    externalId: `announcement:${a.id}`,
    originalUrl: safeUrl(a.alternateLink),
    text: a.text,
    postedAt: new Date(a.creationTime),
    attachments: attachmentsOf(a.materials),
  };
}

/**
 * Classroom due dates and times are in UTC. Google leaves out fields that are
 * zero, so `dueTime: {}` means 00:00 UTC. If there is no dueTime at all, the
 * end of that day (23:59 UTC) is used and the text states only the date.
 */
export function dueInstant(w: GoogleCourseWork): Date | null {
  if (!w.dueDate) return null;
  const { year, month, day } = w.dueDate;
  const [h, m] = w.dueTime ? [w.dueTime.hours ?? 0, w.dueTime.minutes ?? 0] : [23, 59];
  const at = new Date(Date.UTC(year, month - 1, day, h, m));
  return Number.isNaN(at.getTime()) ? null : at;
}

const WORK_TYPES: Record<string, string> = { ASSIGNMENT: "Assignment", SHORT_ANSWER_QUESTION: "Question", MULTIPLE_CHOICE_QUESTION: "Question" };

/** The text stored for a piece of coursework: what Classroom says, with the due date written out in the student's time zone. */
export function courseWorkMessage(w: GoogleCourseWork, courseName: string, due: Date | null, timeZone: string): Message {
  const lines = [w.title || "Classwork", `${WORK_TYPES[w.workType ?? ""] ?? "Classwork"} in ${courseName}`];
  if (due) lines.push(`Due: ${formatStatedDate(due, timeZone, Boolean(w.dueTime))}`);
  if (w.description?.trim()) lines.push("", w.description.trim());
  return {
    // The due date is part of the ID, so a moved deadline arrives as a new item.
    externalId: `coursework:${w.id}:${due?.toISOString() ?? "none"}`,
    originalUrl: safeUrl(w.alternateLink),
    text: lines.join("\n"),
    postedAt: new Date(w.creationTime),
    attachments: attachmentsOf(w.materials),
  };
}
