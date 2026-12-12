import "server-only";
import type { SourceFileStatus } from "@/generated/prisma/client";
import { DOCX, type DetectedType } from "@/lib/file-types";
import { readText } from "@/modules/files/read-text";
import { checkUpload, storeFile } from "@/modules/files/service";
import { recalculateRelevance } from "@/modules/inbox/service";
import { db } from "@/server/db";
import type { NormalizedTelegramMessage } from "./parse";

// Saves files forwarded to the bot (O8c, ADR-033). Runs after the bot has
// answered, so Telegram isn't kept waiting. Each attachment gets a SourceFile
// row first (PENDING), then SAVED or a reason it wasn't.

/** Telegram lets bots download files up to 20 MB (Bot API getFile). */
export const TELEGRAM_MAX_BYTES = 20 * 1024 * 1024;
export const TELEGRAM_FILE_TYPES: DetectedType[] = ["application/pdf", DOCX, "image/png", "image/jpeg", "image/webp"];
const SAVEABLE_KINDS = new Set(["document", "photo"]);
const TIMEOUT_MS = 30_000;

export type TelegramApi = { token: string; apiBase: string };
export type PendingFile = { position: number; telegramFileId: string | null; kind: string; fileName: string | null; sizeBytes: number | null };

/** Which attachments to try, and the rows to create for them now. Video and audio are marked unsupported without downloading. */
export function pendingFiles(msg: Pick<NormalizedTelegramMessage, "attachments" | "telegramFileIds">): PendingFile[] {
  return msg.attachments.map((a, position) => ({ position, telegramFileId: msg.telegramFileIds[position] ?? null, kind: a.kind, fileName: a.fileName, sizeBytes: a.sizeBytes }));
}

function firstStatus(f: PendingFile): SourceFileStatus {
  if (!SAVEABLE_KINDS.has(f.kind)) return "UNSUPPORTED";
  if (f.sizeBytes !== null && f.sizeBytes > TELEGRAM_MAX_BYTES) return "TOO_LARGE";
  if (!f.telegramFileId) return "FAILED";
  return "PENDING";
}

/** Creates the rows right away so the Inbox can say "Saving…" or why a file wasn't saved. Returns the ones to download. */
export async function recordPendingFiles(userId: string, sourceMessageId: string, files: PendingFile[]) {
  if (files.length === 0) return [];
  await db.sourceFile.createMany({
    data: files.map((f) => ({ userId, sourceMessageId, position: f.position, status: firstStatus(f) })),
    skipDuplicates: true,
  });
  return files.filter((f) => firstStatus(f) === "PENDING");
}

async function download(api: TelegramApi, telegramFileId: string): Promise<Uint8Array | "too-large"> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const info = await fetch(`${api.apiBase}/bot${api.token}/getFile?file_id=${encodeURIComponent(telegramFileId)}`, { signal });
  const body = (await info.json()) as { ok?: boolean; result?: { file_path?: string; file_size?: number } };
  const filePath = body.result?.file_path;
  if (!info.ok || !body.ok || !filePath) throw new Error(`getFile failed (${info.status})`);
  if ((body.result?.file_size ?? 0) > TELEGRAM_MAX_BYTES) return "too-large";

  const res = await fetch(`${api.apiBase}/file/bot${api.token}/${filePath.split("/").map(encodeURIComponent).join("/")}`, { signal, redirect: "error" });
  if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
  // Read at most 20 MB, whatever the server claims.
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > TELEGRAM_MAX_BYTES) {
      await reader.cancel();
      return "too-large";
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Downloads and stores each pending file, reads the text of PDFs and Word
 * files, then sorts the announcement again with that text. Never throws: a
 * failure is recorded on the row.
 */
export async function saveTelegramFiles(api: TelegramApi, userId: string, sourceMessageId: string, files: PendingFile[]) {
  let readAny = false;
  for (const f of files) {
    const where = { sourceMessageId_position: { sourceMessageId, position: f.position } };
    let status: SourceFileStatus = "FAILED";
    try {
      const bytes = await download(api, f.telegramFileId!);
      if (bytes === "too-large") {
        status = "TOO_LARGE";
      } else {
        const fallback = f.kind === "photo" ? "photo.jpg" : "file";
        const checked = await checkUpload({ bytes, name: f.fileName ?? fallback }, { maxBytes: TELEGRAM_MAX_BYTES, types: TELEGRAM_FILE_TYPES });
        if (checked.ok) {
          await storeFile(userId, checked.file, (tx, fileId) => tx.sourceFile.update({ where, data: { fileId, status: "SAVED" } }));
          const text = await readText(checked.file.bytes, checked.file.mimeType);
          await db.sourceFile.update({ where, data: { textStatus: text.status, extractedText: text.status === "READ" ? text.text : null } });
          readAny ||= text.status === "READ";
          continue;
        }
        status = checked.problem === "wrong-type" ? "UNSUPPORTED" : checked.problem === "too-large" ? "TOO_LARGE" : "FAILED";
      }
    } catch (error) {
      // The token is part of the URL, so log only the message, never the request.
      console.error("Saving a Telegram file failed:", error instanceof Error ? error.message.replace(api.token, "<token>") : "unknown error");
    }
    await db.sourceFile.update({ where, data: { status } });
  }
  if (readAny) {
    const message = await db.sourceMessage.findFirst({ where: { id: sourceMessageId, userId }, select: { announcementId: true } });
    if (message) {
      await recalculateRelevance(userId, "FILE_READ", new Date(), { announcementId: message.announcementId }).catch((error) =>
        console.error("Sorting again after reading a file failed", error),
      );
    }
  }
}
