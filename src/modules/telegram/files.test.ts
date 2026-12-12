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
});
