import "server-only";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { Prisma } from "@/generated/prisma/client";
import { cleanFileName, detectFileType, EXTENSIONS, isImageType, type DetectedType } from "@/lib/file-types";
import { db } from "@/server/db";
import { fileStorage } from "@/server/storage";

// Private files (ADR-033). Every upload goes through checkUpload: size limit,
// type from the bytes, and images re-encoded so hidden data (location in a
// photo's EXIF, anything appended after the image) is dropped.

export const RECEIPT_TYPES: DetectedType[] = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
// A tiny file can still describe a huge image ("decompression bomb"); refuse above 40 megapixels.
const MAX_PIXELS = 40_000_000;

export type CheckedFile = { bytes: Buffer; mimeType: DetectedType; originalName: string };
export type UploadProblem = "missing" | "too-large" | "wrong-type" | "unreadable";

export async function checkUpload(
  input: { bytes: Uint8Array; name: string },
  rules: { maxBytes: number; types: DetectedType[] },
): Promise<{ ok: true; file: CheckedFile } | { ok: false; problem: UploadProblem }> {
  if (input.bytes.length === 0) return { ok: false, problem: "missing" };
  if (input.bytes.length > rules.maxBytes) return { ok: false, problem: "too-large" };
  const type = detectFileType(input.bytes, input.name);
  if (!type || !rules.types.includes(type)) return { ok: false, problem: "wrong-type" };

  let bytes = Buffer.from(input.bytes);
  // Only images are re-encoded. (Before L5 everything that wasn't a PDF went
  // through the image encoder, which made Word files from Telegram fail.)
  if (isImageType(type)) {
    try {
      const image = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate(); // apply EXIF rotation, then drop EXIF
      bytes =
        type === "image/png" ? await image.png().toBuffer()
        : type === "image/webp" ? await image.webp({ quality: 85 }).toBuffer()
        : await image.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    } catch {
      return { ok: false, problem: "unreadable" };
    }
    if (bytes.length > rules.maxBytes) return { ok: false, problem: "too-large" };
  }
  const fallback = `file.${EXTENSIONS[type]}`;
  return { ok: true, file: { bytes, mimeType: type, originalName: cleanFileName(input.name, fallback) } };
}

function newStorageKey() {
  const id = randomUUID();
  return `${id.slice(0, 2)}/${id}`;
}

/**
 * Writes the bytes, then the database row(s) in one transaction via `link`.
 * If the transaction fails, the bytes are removed again, so no file is left
 * without a row.
 */
export async function storeFile<T>(
  userId: string,
  file: CheckedFile,
  link: (tx: Prisma.TransactionClient, fileId: string) => Promise<T>,
): Promise<T> {
  const storageKey = newStorageKey();
  const storage = fileStorage();
  await storage.put(storageKey, file.bytes);
  try {
    return await db.$transaction(async (tx) => {
      const row = await tx.storedFile.create({
        data: {
          userId,
          storageKey,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.bytes.length,
          sha256: createHash("sha256").update(file.bytes).digest("hex"),
        },
        select: { id: true },
      });
      return link(tx, row.id);
    });
  } catch (error) {
    await storage.delete(storageKey).catch(() => {});
    throw error;
  }
}

/** The student's own file with its bytes, or null (also when it belongs to someone else). */
export async function readFileForUser(userId: string, fileId: string) {
  const row = await db.storedFile.findFirst({ where: { id: fileId, userId } });
  if (!row) return null;
  const bytes = await fileStorage().get(row.storageKey);
  return bytes ? { ...row, bytes } : null;
}

/**
 * Removes bytes after their rows are gone. Rows are always deleted first: a
 * leftover file nobody can reach is better than a row pointing at nothing.
 */
export async function removeStoredBytes(storageKeys: string[]) {
  const storage = fileStorage();
  for (const key of storageKeys) {
    await storage.delete(key).catch((error) => console.error("Could not remove stored file", key, error));
  }
}
