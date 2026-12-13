import "server-only";
import { after } from "next/server";
import type { ResourceTextStatus } from "@/generated/prisma/client";
import { DOCX, isImageType, type DetectedType } from "@/lib/file-types";
import { LIBRARY_MAX_FILE_BYTES, READING_GIVE_UP_MS } from "@/lib/resources";
import { readText } from "@/modules/files/read-text";
import { checkUpload, storeFile, type CheckedFile, type UploadProblem } from "@/modules/files/service";
import { db } from "@/server/db";
import { fileStorage } from "@/server/storage";
import { titleFromFileName, type FileDetailsInput, type LinkTarget } from "./schema";
import { addLink, TargetNotFound } from "./service";

// Uploaded Library files (Phase 3, L5, ADR-038). Files are stored privately
// like receipts (ADR-033); their text is read in the background without AI.
//
// The one rule that matters most: reading the text never deletes or changes
// the stored file. Reading only ever writes textStatus / extractedText.

export const LIBRARY_FILE_TYPES: DetectedType[] = ["application/pdf", DOCX, "image/png", "image/jpeg", "image/webp", "text/plain", "text/markdown"];

export type FileUploadResult =
  | { ok: true; id: string; reading: boolean }
  | { ok: false; reason: UploadProblem | "target-not-found" };

function firstTextStatus(mimeType: string): ResourceTextStatus {
  return isImageType(mimeType) ? "NOT_READ" : "READING";
}

/**
 * Checks and stores the file, then creates the entry and its links in one
 * transaction. If a link target isn't the student's, nothing is kept (storeFile
 * removes the bytes again). The caller starts reading with queueReading().
 */
export async function createFileResource(
  userId: string,
  upload: { bytes: Uint8Array; name: string },
  details: FileDetailsInput,
  targets: LinkTarget[] = [],
): Promise<FileUploadResult> {
  const checked = await checkUpload(upload, { maxBytes: LIBRARY_MAX_FILE_BYTES, types: LIBRARY_FILE_TYPES });
  if (!checked.ok) return { ok: false, reason: checked.problem };
  return createFromChecked(userId, checked.file, details, targets);
}

async function createFromChecked(
  userId: string,
  file: CheckedFile,
  details: FileDetailsInput,
  targets: LinkTarget[],
  extra: { sourceFileId?: string; text?: { status: ResourceTextStatus; text: string | null } } = {},
): Promise<FileUploadResult> {
  const textStatus = extra.text?.status ?? firstTextStatus(file.mimeType);
  try {
    const id = await storeFile(userId, file, async (tx, fileId) => {
      const row = await tx.resource.create({
        data: {
          userId,
          type: "FILE",
          title: details.title || titleFromFileName(file.originalName),
          description: details.description || null,
          fileId,
          textStatus,
          extractedText: textStatus === "READ" ? (extra.text?.text ?? null) : null,
          textUpdatedAt: new Date(),
          sourceFileId: extra.sourceFileId ?? null,
        },
        select: { id: true },
      });
      for (const target of targets) {
        if (!(await addLink(tx, userId, row.id, target))) throw new TargetNotFound();
      }
      return row.id;
    });
    return { ok: true, id, reading: textStatus === "READING" };
  } catch (error) {
    if (error instanceof TargetNotFound) return { ok: false, reason: "target-not-found" };
    throw error;
  }
}

/** Renames an uploaded file's entry or changes its description. The file itself never changes. */
export async function updateFileDetails(userId: string, id: string, details: FileDetailsInput) {
  const row = await db.resource.findFirst({ where: { id, userId, type: "FILE" }, select: { id: true, file: { select: { originalName: true } } } });
  if (!row?.file) return false;
  const { count } = await db.resource.updateMany({
    where: { id: row.id, userId, type: "FILE" },
    data: { title: details.title || titleFromFileName(row.file.originalName), description: details.description || null },
  });
  return count === 1;
}

/**
 * Reads the text of one entry's file and records the result. Only acts on an
 * entry that is READING, so a duplicate run is harmless. Never throws and
 * never touches the stored file: any failure only sets FAILED.
 *
 * This is the whole background job. To move to a job queue later (ADR-021),
 * queue `{ userId, resourceId }` and call this from the worker.
 */
export async function readResourceText(userId: string, resourceId: string): Promise<ResourceTextStatus | null> {
  try {
    const row = await db.resource.findFirst({
      where: { id: resourceId, userId, type: "FILE", textStatus: "READING" },
      select: { id: true, file: { select: { storageKey: true, mimeType: true } } },
    });
    if (!row?.file) return null;
    const bytes = await fileStorage().get(row.file.storageKey);
    const result = bytes ? await readText(bytes, row.file.mimeType) : ({ status: "FAILED" } as const);
    if (!bytes) console.error("Library file bytes missing for", row.id);
    await db.resource.updateMany({
      where: { id: row.id, userId, textStatus: "READING" },
      data: { textStatus: result.status, extractedText: result.status === "READ" ? result.text : null, textUpdatedAt: new Date() },
    });
    return result.status;
  } catch (error) {
    console.error("Reading a Library file failed:", error instanceof Error ? error.message : "unknown error");
    await db.resource
      .updateMany({ where: { id: resourceId, userId, textStatus: "READING" }, data: { textStatus: "FAILED", textUpdatedAt: new Date() } })
      .catch(() => {});
    return "FAILED";
  }
}

/** Starts reading after the response is sent (ADR-035). The only place that decides *how* reading runs. */
export function queueReading(userId: string, resourceId: string) {
  after(() => readResourceText(userId, resourceId));
}

/**
 * "Try again": allowed when reading failed, or when it has been stuck on
 * READING too long (the server restarted mid-read). Returns false otherwise.
 */
export async function retryReading(userId: string, resourceId: string, now: Date = new Date()) {
  const stale = new Date(now.getTime() - READING_GIVE_UP_MS);
  const { count } = await db.resource.updateMany({
    where: {
      id: resourceId,
      userId,
      type: "FILE",
      OR: [{ textStatus: "FAILED" }, { textStatus: "READING", OR: [{ textUpdatedAt: null }, { textUpdatedAt: { lt: stale } }] }],
    },
    data: { textStatus: "READING", extractedText: null, textUpdatedAt: now },
  });
  return count === 1;
}

export type SaveSourceFileResult = { ok: true; id: string; reading: boolean; existing: boolean } | { ok: false; reason: "not-found" };

/**
 * Saves a file that came with an Inbox announcement to the Library (closes the
 * Inbox gap I4). The bytes are copied into a new stored file, so deleting the
 * announcement or the Library entry never affects the other. Text already read
 * is copied too, so it isn't read twice.
 */
export async function saveSourceFileToLibrary(userId: string, sourceFileId: string): Promise<SaveSourceFileResult> {
  const source = await db.sourceFile.findFirst({
    where: { id: sourceFileId, userId, status: "SAVED" },
    select: {
      id: true,
      textStatus: true,
      extractedText: true,
      libraryEntry: { select: { id: true } },
      file: { select: { id: true, originalName: true, mimeType: true, storageKey: true } },
    },
  });
  if (!source?.file) return { ok: false, reason: "not-found" };
  if (source.libraryEntry) return { ok: true, id: source.libraryEntry.id, reading: false, existing: true };
  const bytes = await fileStorage().get(source.file.storageKey);
  if (!bytes) return { ok: false, reason: "not-found" };
  const mimeType = source.file.mimeType as DetectedType;
  const text =
    source.textStatus === "READ" ? { status: "READ" as const, text: source.extractedText }
    : source.textStatus === "NO_TEXT" ? { status: "NO_TEXT" as const, text: null }
    : { status: firstTextStatus(mimeType), text: null };
  // The file was checked when it arrived (checkUpload), so it is stored as it is.
  const result = await createFromChecked(userId, { bytes, mimeType, originalName: source.file.originalName }, { title: "", description: "" }, [], { sourceFileId: source.id, text });
  if (!result.ok) return { ok: false, reason: "not-found" };
  return { ...result, existing: false };
}
