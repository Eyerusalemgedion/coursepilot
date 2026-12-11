import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { parseDateOnly } from "@/lib/dates";
import { extract, normalizeForHash, RULES_EXTRACTOR } from "@/lib/inbox/extract";
import { matchAnnouncement, type Reason } from "@/lib/inbox/match";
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

const hashText = (text: string) => createHash("sha256").update(normalizeForHash(text)).digest("hex");

/**
 * Adds an announcement the student pasted. Runs the rules extractor and the
 * relevance matcher against the student's current academic profile. Pasting
 * the same text twice returns the existing announcement instead of a copy.
 */
export async function addPastedAnnouncement(
  userId: string,
  input: PasteInput,
  // The student's local date (UTC midnight), used when they leave "Date posted" empty.
  today: Date = parseDateOnly(new Date().toISOString().slice(0, 10))!,
): Promise<AddResult> {
  const contentHash = hashText(input.text);
  const existing = await db.sourceMessage.findFirst({ where: { userId, contentHash }, select: { announcementId: true } });
  if (existing) return { ok: false, reason: "duplicate", existingId: existing.announcementId };

  const extraction = extract(input.text);
  const profile = await getAcademicProfile(userId);
  const result = matchAnnouncement(input.text, extraction.facts, profile);

  const facts: Prisma.AnnouncementFactCreateManyAnnouncementInput[] = extraction.facts.map((f) => ({
    ...f,
    userId,
    extractor: RULES_EXTRACTOR,
  }));
  if (extraction.categoryEvidence) {
    facts.push({
      userId,
      name: "CATEGORY",
      value: extraction.category,
      provenance: "INFERRED",
      evidence: extraction.categoryEvidence,
      extractor: RULES_EXTRACTOR,
    });
  }

  const row = await db.announcement.create({
    data: {
      userId,
      title: extraction.title,
      category: extraction.category,
      relevance: result.relevance,
      relevanceReasons: result.reasons as unknown as Prisma.InputJsonValue,
      publishedAt: input.postedOn ?? today,
      messages: {
        create: {
          userId,
          kind: "MANUAL",
          sourceLabel: input.sourceLabel,
          originalUrl: input.originalUrl,
          text: input.text,
          postedAt: input.postedOn,
          contentHash,
        },
      },
      facts: { createMany: { data: facts } },
      // Courses come from this user's own profile, so they belong to them.
      courses: { create: result.courseLinks.map((l) => ({ userId, courseId: l.courseId, reason: l.reason, setBy: "SYSTEM" as const })) },
    },
  });
  return { ok: true, data: { id: row.id, title: row.title } };
}

const listInclude = {
  messages: { orderBy: { receivedAt: "asc" }, take: 1, select: { sourceLabel: true, kind: true, originalUrl: true } },
  courses: { select: { course: { select: { id: true, title: true, code: true } } } },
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
    },
  });
  return row ? { ...row, relevanceReasons: row.relevanceReasons as unknown as Reason[] } : null;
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
