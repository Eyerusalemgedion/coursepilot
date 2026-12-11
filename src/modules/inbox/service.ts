import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { parseDateOnly } from "@/lib/dates";
import { extract, normalizeForHash, RULES_EXTRACTOR } from "@/lib/inbox/extract";
import { matchAnnouncement, type Reason } from "@/lib/inbox/match";
import { SUGGESTION_RULES, suggestActions, type SuggestionPayload } from "@/lib/inbox/suggest";
import { getAcademicProfile } from "@/modules/studies/service";
import { db } from "@/server/db";
import type { InboxCategory, ListFilter, PasteInput } from "./schema";

// Academic Inbox (docs/ACADEMIC_INBOX.md). Ownership works like the rest of
// the app: every query has `userId`, writes use `{ id, userId }`, and a linked
// course must belong to the same user. The original text is never changed;
// students' corrections are stored with DecidedBy USER.

export type AddResult =
  | { ok: true; data: { id: string; title: string } }
  | { ok: false; reason: "duplicate"; existingId: string };

export type AttachmentInfo = { kind: string; fileName: string | null; mimeType: string | null; sizeBytes: number | null };

/** A message from any source, already normalized by its connector (ADR-022). */
export type IncomingMessage = {
  kind: "MANUAL" | "TELEGRAM_FORWARD" | "CALENDAR_FEED" | "GOOGLE_CLASSROOM";
  /** The source's own ID for the message. Receiving the same ID again changes nothing. */
  externalId: string | null;
  sourceLabel: string | null;
  originalUrl: string | null;
  text: string;
  /** When it was published at the source, if known. */
  postedAt: Date | null;
  attachments?: AttachmentInfo[];
  /**
   * Set when where the message came from already says it is for this student,
   * e.g. it was posted in a Classroom course they are enrolled in. It makes the
   * item relevant with this reason, and links `courseId` (checked to be theirs).
   */
  sourceRelevance?: { reason: string; courseId: string | null };
};

export type IngestResult = {
  /** added: new announcement. merged: same text already in the inbox, this source was added to it. */
  status: "added" | "merged" | "already-received";
  id: string;
  title: string;
  relevance: "RELEVANT" | "NOT_RELEVANT" | "NEEDS_REVIEW";
};

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Same text (ignoring case and spacing) hashes the same. A file with no text hashes by its file names. */
function contentHashOf(msg: Pick<IncomingMessage, "text" | "attachments">) {
  if (msg.text.trim()) return sha256(normalizeForHash(msg.text));
  const names = (msg.attachments ?? []).map((a) => a.fileName ?? a.kind).join("|");
  return sha256(`attachments-only:${names}`);
}

const todayUtc = () => parseDateOnly(new Date().toISOString().slice(0, 10))!;

/** A calendar date (UTC midnight) for sorting and display. */
const dateOnly = (d: Date) => parseDateOnly(d.toISOString().slice(0, 10))!;

/**
 * The one way a message becomes an announcement, whatever its source.
 * Stores the original, runs the rules extractor and the relevance matcher
 * against the student's current academic profile, and links matched courses.
 * Idempotent: the same source message ID is never stored twice, and the same
 * text from a second source is attached to the existing announcement.
 */
export async function ingestMessage(userId: string, msg: IncomingMessage, today: Date = todayUtc()): Promise<IngestResult> {
  const summary = { id: true, title: true, relevance: true } as const;
  if (msg.externalId) {
    const seen = await db.sourceMessage.findUnique({
      where: { userId_kind_externalId: { userId, kind: msg.kind, externalId: msg.externalId } },
      select: { announcement: { select: summary } },
    });
    if (seen) return { status: "already-received", ...seen.announcement };
  }

  const contentHash = contentHashOf(msg);
  const message = {
    userId,
    kind: msg.kind,
    externalId: msg.externalId,
    sourceLabel: msg.sourceLabel,
    originalUrl: msg.originalUrl,
    text: msg.text,
    postedAt: msg.postedAt,
    attachments: msg.attachments?.length ? (msg.attachments as unknown as Prisma.InputJsonValue) : undefined,
    contentHash,
  };

  const same = await db.sourceMessage.findFirst({
    where: { userId, contentHash },
    orderBy: { receivedAt: "asc" },
    select: { announcement: { select: summary } },
  });
  if (same) {
    await db.sourceMessage.create({ data: { ...message, announcementId: same.announcement.id } });
    return { status: "merged", ...same.announcement };
  }

  const extraction = extract(msg.text);
  const fileTitle = msg.attachments?.find((a) => a.fileName)?.fileName;
  const title = extraction.title || fileTitle || "Attachment without text";
  // File names often carry the course code ("CS401_Lecture3.pdf"), so they are read too,
  // with _ and . as spaces so "CS401_Lecture3" still contains the word "CS401".
  const fileNames = (msg.attachments ?? []).map((a) => (a.fileName ?? "").replace(/[_.]+/g, " ")).filter(Boolean);
  const matchText = [msg.text, ...fileNames].join("\n");
  const matchExtraction = fileNames.length ? extract(matchText) : extraction;
  const profile = await getAcademicProfile(userId);
  const result = matchAnnouncement(matchText, matchExtraction.facts, profile);
  if (msg.sourceRelevance) await applySourceRelevance(userId, result, msg.sourceRelevance);

  const facts: Prisma.AnnouncementFactCreateManyAnnouncementInput[] = matchExtraction.facts.map((f) => ({
    ...f,
    userId,
    extractor: RULES_EXTRACTOR,
  }));
  if (matchExtraction.categoryEvidence) {
    facts.push({
      userId,
      name: "CATEGORY",
      value: matchExtraction.category,
      provenance: "INFERRED",
      evidence: matchExtraction.categoryEvidence,
      extractor: RULES_EXTRACTOR,
    });
  }

  const row = await db.announcement.create({
    data: {
      userId,
      title,
      category: matchExtraction.category,
      relevance: result.relevance,
      relevanceReasons: result.reasons as unknown as Prisma.InputJsonValue,
      publishedAt: msg.postedAt ? dateOnly(msg.postedAt) : today,
      messages: { create: message },
      facts: { createMany: { data: facts } },
      // Courses come from this user's own profile, so they belong to them.
      courses: { create: result.courseLinks.map((l) => ({ userId, courseId: l.courseId, reason: l.reason, setBy: "SYSTEM" as const })) },
      // Proposals only: nothing is created until the student accepts one.
      suggestions: {
        create: suggestActions({
          category: matchExtraction.category,
          title,
          text: matchText,
          facts: matchExtraction.facts,
          linkedCourseIds: result.courseLinks.map((l) => l.courseId),
          today: today.toISOString().slice(0, 10),
        }).map((sg) => ({ userId, kind: sg.kind, payload: sg.payload as unknown as Prisma.InputJsonValue, proposedBy: SUGGESTION_RULES })),
      },
    },
    select: summary,
  });
  return { status: "added", ...row };
}

async function applySourceRelevance(userId: string, result: ReturnType<typeof matchAnnouncement>, source: NonNullable<IncomingMessage["sourceRelevance"]>) {
  result.relevance = "RELEVANT";
  result.reasons.unshift({ kind: "match", text: source.reason });
  if (!source.courseId || result.courseLinks.some((l) => l.courseId === source.courseId)) return;
  const course = await db.course.findFirst({ where: { id: source.courseId, userId }, select: { id: true } });
  if (course) result.courseLinks.unshift({ courseId: course.id, reason: source.reason });
}

/**
 * Adds an announcement the student pasted. Pasting the same text twice is
 * refused and points to the existing announcement instead of making a copy.
 */
export async function addPastedAnnouncement(
  userId: string,
  input: PasteInput,
  // The student's local date (UTC midnight), used when they leave "Date posted" empty.
  today: Date = todayUtc(),
): Promise<AddResult> {
  const existing = await db.sourceMessage.findFirst({
    where: { userId, contentHash: contentHashOf({ text: input.text }) },
    select: { announcementId: true },
  });
  if (existing) return { ok: false, reason: "duplicate", existingId: existing.announcementId };
  const result = await ingestMessage(
    userId,
    { kind: "MANUAL", externalId: null, sourceLabel: input.sourceLabel, originalUrl: input.originalUrl, text: input.text, postedAt: input.postedOn },
    today,
  );
  return { ok: true, data: { id: result.id, title: result.title } };
}

const listInclude = {
  messages: { orderBy: { receivedAt: "asc" }, take: 1, select: { sourceLabel: true, kind: true, originalUrl: true } },
  courses: { select: { course: { select: { id: true, title: true, code: true } } } },
  _count: { select: { suggestions: { where: { status: "PROPOSED" } } } },
} as const satisfies Prisma.AnnouncementInclude;

export async function listAnnouncements(userId: string, filter: ListFilter, limit = 100) {
  const where: Prisma.AnnouncementWhereInput = { userId };
  if (filter.view === "for-me") where.relevance = "RELEVANT";
  if (filter.view === "review") where.relevance = "NEEDS_REVIEW";
  if (filter.view === "saved") where.savedAt = { not: null };
  if (filter.category) where.category = filter.category;
  if (filter.course) where.courses = { some: { courseId: filter.course } };
  if (filter.unread) where.readAt = null;
  if (filter.q) {
    where.OR = [
      { title: { contains: filter.q, mode: "insensitive" } },
      { messages: { some: { text: { contains: filter.q, mode: "insensitive" } } } },
    ];
  }
  const rows = await db.announcement.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
    include: listInclude,
  });
  return rows.map((r) => ({ ...r, relevanceReasons: r.relevanceReasons as unknown as Reason[] }));
}

export type AnnouncementListItem = Awaited<ReturnType<typeof listAnnouncements>>[number];

/** Unread counts for the tabs and the dashboard card. */
export async function inboxCounts(userId: string) {
  const [forMeUnread, review, total] = await Promise.all([
    db.announcement.count({ where: { userId, relevance: "RELEVANT", readAt: null } }),
    db.announcement.count({ where: { userId, relevance: "NEEDS_REVIEW", readAt: null } }),
    db.announcement.count({ where: { userId } }),
  ]);
  return { forMeUnread, review, total };
}

export async function getAnnouncement(userId: string, id: string) {
  const row = await db.announcement.findFirst({
    where: { id, userId },
    include: {
      messages: { orderBy: { receivedAt: "asc" } },
      facts: { orderBy: [{ name: "asc" }, { createdAt: "asc" }] },
      courses: { orderBy: { createdAt: "asc" }, include: { course: { select: { id: true, title: true, code: true } } } },
      suggestions: { where: { status: { not: "DISMISSED" } }, orderBy: { createdAt: "asc" } },
    },
  });
  return row
    ? {
        ...row,
        relevanceReasons: row.relevanceReasons as unknown as Reason[],
        suggestions: row.suggestions.map((sg) => ({ ...sg, payload: sg.payload as unknown as SuggestionPayload })),
      }
    : null;
}

async function changed(userId: string, id: string, data: Prisma.AnnouncementUpdateManyMutationInput) {
  const { count } = await db.announcement.updateMany({ where: { id, userId }, data });
  return count === 1;
}

export const setRead = (userId: string, id: string, read: boolean, now = new Date()) =>
  changed(userId, id, { readAt: read ? now : null });

/** Marks as read only if it is unread, so the first-read time is kept. */
export async function markReadOnOpen(userId: string, id: string, now = new Date()) {
  await db.announcement.updateMany({ where: { id, userId, readAt: null }, data: { readAt: now } });
}

export const setSaved = (userId: string, id: string, saved: boolean, now = new Date()) =>
  changed(userId, id, { savedAt: saved ? now : null });

/** The student's own decision. CoursePilot's reasons stay visible next to it. */
export const setRelevance = (userId: string, id: string, relevance: "RELEVANT" | "NOT_RELEVANT") =>
  changed(userId, id, { relevance, relevanceSetBy: "USER" });

export const setCategory = (userId: string, id: string, category: InboxCategory) =>
  changed(userId, id, { category, categorySetBy: "USER" });

export type LinkResult = { ok: true } | { ok: false; reason: "not-found" | "course-not-found" };

export async function linkCourse(userId: string, id: string, courseId: string): Promise<LinkResult> {
  const [announcement, course] = await Promise.all([
    db.announcement.count({ where: { id, userId } }),
    db.course.findFirst({ where: { id: courseId, userId }, select: { title: true } }),
  ]);
  if (announcement !== 1) return { ok: false, reason: "not-found" };
  if (!course) return { ok: false, reason: "course-not-found" };
  await db.announcementCourse.upsert({
    where: { announcementId_courseId: { announcementId: id, courseId } },
    create: { userId, announcementId: id, courseId, reason: "You linked this course", setBy: "USER" },
    update: {},
  });
  return { ok: true };
}

export async function unlinkCourse(userId: string, id: string, courseId: string) {
  const { count } = await db.announcementCourse.deleteMany({ where: { userId, announcementId: id, courseId } });
  return count === 1;
}

/** Only ever called from the student's own delete button; CoursePilot never deletes announcements. */
export async function deleteAnnouncement(userId: string, id: string) {
  const { count } = await db.announcement.deleteMany({ where: { id, userId } });
  return count === 1;
}
