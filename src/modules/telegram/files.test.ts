import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { readFileForUser } from "@/modules/files/service";
import { deleteAnnouncement, getAnnouncement, ingestMessage } from "@/modules/inbox/service";
import { readResourceText, saveSourceFileToLibrary } from "@/modules/library/files";
import { getResource } from "@/modules/library/service";
import { pendingFiles, recordPendingFiles, saveTelegramFiles, type TelegramApi } from "./files";
import { normalizeMessage, TelegramMessage } from "./parse";

// A fake Telegram Bot API: getFile and the file download, nothing else.
const TOKEN = "123456:test-token-test-token-test-token-xx";
const PDF = Buffer.from("%PDF-1.4\nCS401 exam timetable\n%%EOF\n");
const EXE = Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
let JPEG: Buffer;
const FILES: Record<string, { path: string; body: () => Buffer; status?: number }> = {};
let server: Server;
let api: TelegramApi;
const requested: string[] = [];

beforeAll(async () => {
  JPEG = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#ff0000" } }).jpeg().withExif({ IFD0: { Artist: "Hidden Person" } }).toBuffer();
  Object.assign(FILES, {
    pdf: { path: "documents/file_1.pdf", body: () => PDF },
    photo: { path: "photos/file_2.jpg", body: () => JPEG },
    exe: { path: "documents/file_3.pdf", body: () => EXE },
    broken: { path: "documents/file_4.pdf", body: () => PDF, status: 500 },
    textpdf: { path: "documents/file_5.pdf", body: () => readFileSync(path.join(__dirname, "../files/fixtures/text.pdf")) },
    docx: { path: "documents/file_6.docx", body: () => readFileSync(path.join(__dirname, "../files/fixtures/text.docx")) },
  });
  server = createServer((req, res) => {
    const url = new URL(req.url!, "http://x");
    requested.push(url.pathname.replace(TOKEN, "<token>"));
    if (url.pathname === `/bot${TOKEN}/getFile`) {
      const f = FILES[url.searchParams.get("file_id") ?? ""];
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(f ? { ok: true, result: { file_id: "x", file_path: f.path, file_size: f.body().length } } : { ok: false, description: "Bad Request: invalid file_id" }));
      return;
    }
    const f = Object.values(FILES).find((x) => url.pathname === `/file/bot${TOKEN}/${x.path}`);
    if (!f || f.status) {
      res.statusCode = f?.status ?? 404;
      res.end();
      return;
    }
    res.end(f.body());
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  api = { token: TOKEN, apiBase: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
});
afterAll(async () => {
  server.close();
  await db.$disconnect();
});
beforeEach(() => {
  requested.length = 0;
  return resetDatabase();
});

const message = (extra: Record<string, unknown>) =>
  normalizeMessage(TelegramMessage.parse({ message_id: Math.floor(Math.random() * 1e9), date: 1_796_900_000, chat: { id: 1, type: "private" }, ...extra }));

async function forward(userId: string, extra: Record<string, unknown>) {
  const msg = message(extra);
  const result = await ingestMessage(userId, { kind: "TELEGRAM_FORWARD", ...msg });
  const toSave = await recordPendingFiles(userId, result.sourceMessageId!, pendingFiles(msg));
  await saveTelegramFiles(api, userId, result.sourceMessageId!, toSave);
  return (await getAnnouncement(userId, result.id))!;
}

describe("saving Telegram files (O8c)", () => {
  it("saves a PDF and a photo privately for the student", async () => {
    const user = await createTestUser("a@example.com");
    const pdf = await forward(user.id, { caption: "Timetable", document: { file_id: "pdf", file_name: "CS401 timetable.pdf", mime_type: "application/pdf", file_size: PDF.length } });
    const saved = pdf.messages[0].files[0];
    expect(saved).toMatchObject({ position: 0, status: "SAVED", file: { originalName: "CS401 timetable.pdf", mimeType: "application/pdf", sizeBytes: PDF.length } });
    expect(Buffer.from((await readFileForUser(user.id, saved.file!.id))!.bytes).equals(PDF)).toBe(true);

    const photo = await forward(user.id, { photo: [{ file_id: "small", file_size: 10 }, { file_id: "photo", file_size: JPEG.length }] });
    const p = photo.messages[0].files[0];
    expect(p).toMatchObject({ status: "SAVED", file: { originalName: "photo.jpg", mimeType: "image/jpeg" } });
    // The largest size was downloaded, and re-saved without its hidden details.
    expect(requested).toContain("/file/bot<token>/photos/file_2.jpg");
    expect((await readFileForUser(user.id, p.file!.id))!.bytes.includes("Hidden Person")).toBe(false);
  });

  it("reads the text of a PDF and sorts the announcement again with it", async () => {
    const user = await createTestUser("t@example.com");
    await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
    const a = await forward(user.id, { caption: "Schedule attached", document: { file_id: "textpdf", file_name: "schedule.pdf" } });
    expect(a.messages[0].files[0]).toMatchObject({ status: "SAVED", textStatus: "READ", extractedText: "CS401 lab schedule for 3rd year students" });
    // The caption alone says nothing about the student; the file names their course.
    expect(a.relevance).toBe("RELEVANT");
    expect(a.courses.map((c) => c.course.code)).toEqual(["CS401"]);
    expect(a.relevanceChanges).toMatchObject([{ fromRelevance: "NEEDS_REVIEW", toRelevance: "RELEVANT", trigger: "FILE_READ" }]);
    // Photos aren't read without AI.
    const photo = await forward(user.id, { photo: [{ file_id: "photo" }] });
    expect(photo.messages[0].files[0].textStatus).toBe("NOT_READ");
  });

  it("records why a file wasn't saved", async () => {
    const user = await createTestUser("b@example.com");
    const video = await forward(user.id, { caption: "Recording", video: { file_id: "video", file_size: 1000 } });
    expect(video.messages[0].files[0].status).toBe("UNSUPPORTED");
    const huge = await forward(user.id, { caption: "Huge", document: { file_id: "pdf", file_name: "big.pdf", file_size: 25 * 1024 * 1024 } });
    expect(huge.messages[0].files[0].status).toBe("TOO_LARGE");
    // Neither was downloaded.
    expect(requested).toEqual([]);

    const exe = await forward(user.id, { caption: "Not a PDF", document: { file_id: "exe", file_name: "notes.pdf" } });
    expect(exe.messages[0].files[0].status).toBe("UNSUPPORTED");
    const broken = await forward(user.id, { caption: "Server error", document: { file_id: "broken", file_name: "x.pdf" } });
    expect(broken.messages[0].files[0].status).toBe("FAILED");
    const unknown = await forward(user.id, { caption: "Unknown id", document: { file_id: "nope", file_name: "y.pdf" } });
    expect(unknown.messages[0].files[0].status).toBe("FAILED");
    expect(await db.storedFile.count()).toBe(0);
  });

  it("deletes saved files with the announcement", async () => {
    const user = await createTestUser("c@example.com");
    const a = await forward(user.id, { caption: "Slides", document: { file_id: "pdf", file_name: "slides.pdf" } });
    expect(await db.storedFile.count({ where: { userId: user.id } })).toBe(1);
    expect(await deleteAnnouncement(user.id, a.id)).toBe(true);
    expect(await db.storedFile.count({ where: { userId: user.id } })).toBe(0);
  });

  it("keeps each student's files to themselves (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const a = await forward(alice.id, { caption: "Alice's file", document: { file_id: "pdf", file_name: "alice.pdf" } });
    const fileId = a.messages[0].files[0].file!.id;
    expect(await readFileForUser(bob.id, fileId)).toBeNull();
    expect(await getAnnouncement(bob.id, a.id)).toBeNull();
    expect(await deleteAnnouncement(bob.id, a.id)).toBe(false);
    expect(await readFileForUser(alice.id, fileId)).not.toBeNull();
  });

  it("saves and reads Word files (they used to be refused by the image check)", async () => {
    const user = await createTestUser("w@example.com");
    const a = await forward(user.id, { caption: "Notice", document: { file_id: "docx", file_name: "notice.docx" } });
    expect(a.messages[0].files[0]).toMatchObject({ status: "SAVED", textStatus: "READ", extractedText: "Notice to all 3rd year students\n\nCS401 midterm moved." });
  });
});

describe("saving an announcement's file to the Library (L5)", () => {
  it("copies the file and its text into a Library entry, once", async () => {
    const user = await createTestUser("lib@example.com");
    const a = await forward(user.id, { caption: "Schedule", document: { file_id: "textpdf", file_name: "schedule.pdf" } });
    const source = a.messages[0].files[0];
    const saved = await saveSourceFileToLibrary(user.id, source.id);
    expect(saved).toMatchObject({ ok: true, reading: false, existing: false });
    if (!saved.ok) throw new Error("save");
    const entry = (await getResource(user.id, saved.id))!;
    expect(entry).toMatchObject({ type: "FILE", title: "schedule", textStatus: "READ", extractedText: "CS401 lab schedule for 3rd year students", sourceFileId: source.id });
    // A separate copy: different stored file, same bytes.
    expect(entry.file!.id).not.toBe(source.file!.id);
    expect(Buffer.from((await readFileForUser(user.id, entry.file!.id))!.bytes).equals(Buffer.from((await readFileForUser(user.id, source.file!.id))!.bytes))).toBe(true);
    // Saving again opens the same entry instead of copying twice.
    expect(await saveSourceFileToLibrary(user.id, source.id)).toEqual({ ok: true, id: saved.id, reading: false, existing: true });
    // The announcement shows it is in the Library.
    expect((await getAnnouncement(user.id, a.id))!.messages[0].files[0].libraryEntry).toEqual({ id: saved.id });

    // Deleting the announcement keeps the Library copy.
    expect(await deleteAnnouncement(user.id, a.id)).toBe(true);
    const kept = (await getResource(user.id, saved.id))!;
    expect(kept.sourceFileId).toBeNull();
    expect(await readFileForUser(user.id, kept.file!.id)).not.toBeNull();
  });

  it("reads the text again when the Inbox couldn't, and leaves photos unread", async () => {
    const user = await createTestUser("lib2@example.com");
    const a = await forward(user.id, { caption: "Notice", document: { file_id: "docx", file_name: "notice.docx" } });
    // Pretend reading failed when it arrived.
    await db.sourceFile.updateMany({ where: { userId: user.id }, data: { textStatus: "FAILED", extractedText: null } });
    const saved = await saveSourceFileToLibrary(user.id, a.messages[0].files[0].id);
    expect(saved).toMatchObject({ ok: true, reading: true });
    if (!saved.ok) throw new Error("save");
    expect(await readResourceText(user.id, saved.id)).toBe("READ");

    const photo = await forward(user.id, { photo: [{ file_id: "photo" }] });
    const p = await saveSourceFileToLibrary(user.id, photo.messages[0].files[0].id);
    if (!p.ok) throw new Error("save");
    expect(p.reading).toBe(false);
    expect((await getResource(user.id, p.id))!.textStatus).toBe("NOT_READ");
  });

  it("only saves the student's own files (cross-user)", async () => {
    const alice = await createTestUser("alice2@example.com");
    const bob = await createTestUser("bob2@example.com");
    const a = await forward(alice.id, { caption: "Alice's file", document: { file_id: "pdf", file_name: "alice.pdf" } });
    expect(await saveSourceFileToLibrary(bob.id, a.messages[0].files[0].id)).toEqual({ ok: false, reason: "not-found" });
    expect(await db.resource.count()).toBe(0);
    // A file that wasn't saved can't be put in the Library either.
    const video = await forward(alice.id, { caption: "Recording", video: { file_id: "video", file_size: 1000 } });
    expect(await saveSourceFileToLibrary(alice.id, video.messages[0].files[0].id)).toEqual({ ok: false, reason: "not-found" });
  });
});
