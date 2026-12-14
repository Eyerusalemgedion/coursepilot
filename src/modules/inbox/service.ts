import "server-only";
import { removeStoredBytes } from "@/modules/files/service";
import { createHash } from "node:crypto";
import type { Prisma, RelevanceTrigger } from "@/generated/prisma/client";
import { parseDateOnly } from "@/lib/dates";
import { extract, normalizeForHash, RULES_EXTRACTOR } from "@/lib/inbox/extract";
import { matchAnnouncement, type Reason } from "@/lib/inbox/match";
import { INBOX_KINDS, SUGGESTION_RULES, suggestActions, type InboxKind, type SuggestionPayload } from "@/lib/inbox/suggest";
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
  /** The stored source message, when this call stored one (not for "already-received"). */
  sourceMessageId?: string;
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
    const stored = await db.sourceMessage.create({ data: { ...message, announcementId: same.announcement.id }, select: { id: true } });
    return { status: "merged", ...same.announcement, sourceMessageId: stored.id };
  }

  const extraction = extract(msg.text);
  const fileTitle = msg.attachments?.find((a) => a.fileName)?.fileName;
  const title = extraction.title || fileTitle || "Attachment without text";
  const { matchText, matchExtraction } = matchInput(msg.text, msg.attachments);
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
      sourceRelevance: msg.sourceRelevance ? (msg.sourceRelevance as unknown as Prisma.InputJsonValue) : undefined,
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
    select: { ...summary, messages: { select: { id: true } } },
  });
  const { messages, ...rest } = row;
  return { status: "added", ...rest, sourceMessageId: messages[0].id };
}

/**
 * The text the matcher reads: the message plus its file names. File names often
 * carry the course code ("CS401_Lecture3.pdf"), so they are read too, with _ and
 * . as spaces so "CS401_Lecture3" still contains the word "CS401". Text read
 * from attached PDFs and Word files (O8c) comes last.
 */
function matchInput(text: string, attachments: AttachmentInfo[] | null | undefined, fileTexts: string[] = []) {
  const fileNames = (attachments ?? []).map((a) => (a.fileName ?? "").replace(/[_.]+/g, " ")).filter(Boolean);
  const matchText = [text, ...fileNames, ...fileTexts].join("\n");
  return { matchText, matchExtraction: extract(matchText) };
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
      messages: {
        orderBy: { receivedAt: "asc" },
        include: { files: { orderBy: { position: "asc" }, select: { id: true, position: true, status: true, textStatus: true, extractedText: true, file: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } }, libraryEntry: { select: { id: true } } } } },
      },
      facts: { orderBy: [{ name: "asc" }, { createdAt: "asc" }] },
      courses: { orderBy: { createdAt: "asc" }, include: { course: { select: { id: true, title: true, code: true } } } },
      suggestions: { where: { status: { not: "DISMISSED" }, kind: { in: [...INBOX_KINDS] } }, orderBy: { createdAt: "asc" } },
      relevanceChanges: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  return row
    ? {
        ...row,
        relevanceReasons: row.relevanceReasons as unknown as Reason[],
        suggestions: row.suggestions.map((sg) => ({ ...sg, kind: sg.kind as InboxKind, payload: sg.payload as unknown as SuggestionPayload })),
        relevanceChanges: row.relevanceChanges.map((c) => ({ ...c, reasons: c.reasons as unknown as Reason[] })),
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
  const row = await db.announcement.findFirst({ where: { id, userId }, select: { unlinkedCourseIds: true } });
  if (row?.unlinkedCourseIds.includes(courseId)) {
    await db.announcement.updateMany({
      where: { id, userId },
      data: { unlinkedCourseIds: row.unlinkedCourseIds.filter((c) => c !== courseId) },
    });
  }
  return { ok: true };
}

export async function unlinkCourse(userId: string, id: string, courseId: string) {
  const { count } = await db.announcementCourse.deleteMany({ where: { userId, announcementId: id, courseId } });
  if (count === 1) {
    // Remembered so a later recalculation doesn't link it again (ADR-032).
    const row = await db.announcement.findFirst({ where: { id, userId }, select: { unlinkedCourseIds: true } });
    if (row && !row.unlinkedCourseIds.includes(courseId)) {
      await db.announcement.updateMany({ where: { id, userId }, data: { unlinkedCourseIds: { push: courseId } } });
    }
  }
  return count === 1;
}

/** Only ever called from the student's own delete button; CoursePilot never deletes announcements. Saved files go with it. */
export async function deleteAnnouncement(userId: string, id: string) {
  const { count, keys } = await db.$transaction(async (tx) => {
    const files = await tx.storedFile.findMany({ where: { userId, sourceFile: { sourceMessage: { announcementId: id, userId } } }, select: { id: true, storageKey: true } });
    const { count } = await tx.announcement.deleteMany({ where: { id, userId } });
    if (count === 0) return { count, keys: [] };
    await tx.storedFile.deleteMany({ where: { userId, id: { in: files.map((f) => f.id) } } });
    return { count, keys: files.map((f) => f.storageKey) };
  });
  await removeStoredBytes(keys);
  return count === 1;
}

// ---- Recalculation after a profile change (ADR-032) ----------------------------

export type RecalculationSummary = { checked: number; changed: number };

const factKey = (f: { name: string; value: string; evidence: string | null }) => `${f.name}|${f.value}|${f.evidence ?? ""}`;

/**
 * Checks every announcement again against the student's current profile, after
 * they changed their institution, program, year, terms or courses.
 *
 * What it changes: relevance (only where CoursePilot decided it, never the
 * student's own choice), the reasons, the stated facts, and it adds links to
 * newly matching courses. What it never changes: the original messages, read
 * and saved states, course links that already exist, links the student removed,
 * and the student's own decisions. Every relevance change is logged with its
 * reasons, so the Inbox can say what moved and why.
 */
export async function recalculateRelevance(
  userId: string,
  trigger: RelevanceTrigger,
  now: Date = new Date(),
  only?: { announcementId: string },
): Promise<RecalculationSummary> {
  const profile = await getAcademicProfile(userId, now);
  const announcements = await db.announcement.findMany({
    where: { userId, ...(only ? { id: only.announcementId } : {}) },
    select: {
      id: true,
      relevance: true,
      relevanceSetBy: true,
      sourceRelevance: true,
      unlinkedCourseIds: true,
      messages: {
        orderBy: { receivedAt: "asc" },
        select: { kind: true, text: true, attachments: true, files: { where: { textStatus: "READ" }, orderBy: { position: "asc" }, select: { extractedText: true } } },
      },
      courses: { select: { courseId: true } },
      facts: { where: { extractor: RULES_EXTRACTOR, name: { not: "CATEGORY" } }, select: { name: true, value: true, evidence: true } },
    },
  });

  let changed = 0;
  for (const a of announcements) {
    const first = a.messages[0];
    if (!first) continue;
    const fileTexts = first.files.map((f) => f.extractedText ?? "").filter(Boolean);
    const { matchText, matchExtraction } = matchInput(first.text, first.attachments as unknown as AttachmentInfo[] | null, fileTexts);
    const result = matchAnnouncement(matchText, matchExtraction.facts, profile);
    const source = a.sourceRelevance as unknown as IncomingMessage["sourceRelevance"] | null;
    // A Classroom item stored before its source reason was kept: its answer
    // came from the source, which can't be checked again here, so leave it.
    if (!source && a.messages.some((m) => m.kind === "GOOGLE_CLASSROOM")) continue;
    if (source) await applySourceRelevance(userId, result, source);

    const reasons = result.reasons as unknown as Prisma.InputJsonValue;
    const linked = new Set([...a.courses.map((c) => c.courseId), ...a.unlinkedCourseIds]);
    const newLinks = result.courseLinks.filter((l) => !linked.has(l.courseId));
    const before = a.facts.map(factKey).sort().join("\n");
    const after = matchExtraction.facts.map((f) => factKey({ ...f, evidence: f.evidence ?? null })).sort().join("\n");

    const moved = await db.$transaction(async (tx) => {
      let moved = false;
      if (a.relevanceSetBy === "SYSTEM" && a.relevance !== result.relevance) {
        // Conditional on the old value, so two runs at once log a change only once.
        const { count } = await tx.announcement.updateMany({
          where: { id: a.id, userId, relevance: a.relevance, relevanceSetBy: "SYSTEM" },
          data: { relevance: result.relevance, relevanceReasons: reasons },
        });
        if (count === 1) {
          await tx.announcementRelevanceChange.create({
            data: { userId, announcementId: a.id, fromRelevance: a.relevance, toRelevance: result.relevance, trigger, reasons },
          });
          moved = true;
        }
      } else {
        // The student's own decision stays; CoursePilot's reasons next to it are refreshed.
        await tx.announcement.updateMany({ where: { id: a.id, userId }, data: { relevanceReasons: reasons } });
      }
      if (newLinks.length) {
        await tx.announcementCourse.createMany({
          data: newLinks.map((l) => ({ userId, announcementId: a.id, courseId: l.courseId, reason: l.reason, setBy: "SYSTEM" as const })),
          skipDuplicates: true,
        });
      }
      if (before !== after) {
        await tx.announcementFact.deleteMany({
          where: { userId, announcementId: a.id, extractor: RULES_EXTRACTOR, name: { not: "CATEGORY" } },
        });
        await tx.announcementFact.createMany({
          data: matchExtraction.facts.map((f) => ({ ...f, userId, announcementId: a.id, extractor: RULES_EXTRACTOR })),
        });
      }
      return moved;
    });
    if (moved) changed++;
  }
  return { checked: announcements.length, changed };
}

/** Automatic re-sorts the student hasn't seen yet, newest first, for the note at the top of the Inbox. */
export async function listUnnoticedChanges(userId: string, limit = 5) {
  const where = { userId, noticedAt: null } as const;
  const [total, rows] = await Promise.all([
    db.announcementRelevanceChange.count({ where }),
    db.announcementRelevanceChange.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { announcement: { select: { id: true, title: true } } },
    }),
  ]);
  return { total, items: rows.map((r) => ({ ...r, reasons: r.reasons as unknown as Reason[] })) };
}

/** "Got it": hides the note. The changes stay in each announcement's history. */
export async function markChangesNoticed(userId: string, now = new Date()) {
  const { count } = await db.announcementRelevanceChange.updateMany({ where: { userId, noticedAt: null }, data: { noticedAt: now } });
  return count;
}
