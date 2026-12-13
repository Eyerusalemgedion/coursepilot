import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { readFileForUser } from "@/modules/files/service";
import { SpaceSchema } from "@/modules/learning/schema";
import { createSpace } from "@/modules/learning/service";
import { db } from "@/server/db";
import { fileStorage } from "@/server/storage";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { createFileResource, readResourceText, retryReading, updateFileDetails } from "./files";
import { FileDetailsSchema, LinkTargetSchema, ResourceFormSchema } from "./schema";
import { deleteResource, getResource, linkResource, listResources, updateResource } from "./service";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const fixture = (name: string) => new Uint8Array(readFileSync(path.join(__dirname, "../files/fixtures", name)));
const details = (o: Partial<Record<"title" | "description", string>> = {}) => FileDetailsSchema.parse({ title: "", description: "", ...o });
const text = (s: string) => new TextEncoder().encode(s);

async function upload(userId: string, name: string, bytes: Uint8Array, o: Partial<Record<"title" | "description", string>> = {}) {
  const r = await createFileResource(userId, { bytes, name }, details(o));
  if (!r.ok) throw new Error(`upload failed: ${r.reason}`);
  return r;
}
async function storedKey(resourceId: string) {
  return (await db.resource.findUniqueOrThrow({ where: { id: resourceId }, select: { file: { select: { storageKey: true } } } })).file!.storageKey;
}

describe("uploading files to the Library (L5)", () => {
  it("stores each allowed type and reads the text of documents in the background", async () => {
    const user = await createTestUser("a@example.com");
    const pdf = await upload(user.id, "C:\\fakepath\\Week 3 notes.pdf", fixture("text.pdf"));
    expect(pdf.reading).toBe(true);
    // Until the background step runs, it says it's reading.
    expect(await getResource(user.id, pdf.id)).toMatchObject({ type: "FILE", title: "Week 3 notes", textStatus: "READING", extractedText: null, url: null, file: { originalName: "Week 3 notes.pdf", mimeType: "application/pdf" } });
    expect(await readResourceText(user.id, pdf.id)).toBe("READ");
    expect(await getResource(user.id, pdf.id)).toMatchObject({ textStatus: "READ", extractedText: "CS401 lab schedule for 3rd year students" });

    const docx = await upload(user.id, "notice.docx", fixture("text.docx"), { title: "Midterm notice", description: "From the department" });
    expect(await readResourceText(user.id, docx.id)).toBe("READ");
    expect(await getResource(user.id, docx.id)).toMatchObject({ title: "Midterm notice", description: "From the department", textStatus: "READ" });

    const md = await upload(user.id, "recursion.md", text("# Recursion\n\n    base case first\n"));
    expect(await readResourceText(user.id, md.id)).toBe("READ");
    expect(await getResource(user.id, md.id)).toMatchObject({ extractedText: "# Recursion\n\n    base case first", file: { mimeType: "text/markdown" } });
    const txt = await upload(user.id, "todo.txt", text("read chapter 4"));
    expect(await readResourceText(user.id, txt.id)).toBe("READ");

    const scan = await upload(user.id, "scan.pdf", fixture("no-text.pdf"));
    expect(await readResourceText(user.id, scan.id)).toBe("NO_TEXT");
  });

  it("stores images without reading them, and without their hidden details", async () => {
    const user = await createTestUser("img@example.com");
    const photo = new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: "#3366cc" } }).jpeg().withExif({ IFD0: { Artist: "Secret Name" } }).toBuffer());
    const r = await upload(user.id, "board.jpg", photo);
    expect(r.reading).toBe(false);
    const entry = (await getResource(user.id, r.id))!;
    expect(entry).toMatchObject({ textStatus: "NOT_READ", file: { mimeType: "image/jpeg" } });
    expect((await readFileForUser(user.id, entry.file!.id))!.bytes.includes("Secret Name")).toBe(false);
    for (const [name, img] of [
      ["a.png", await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } }).png().toBuffer()],
      ["a.webp", await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } }).webp().toBuffer()],
    ] as const) {
      expect((await createFileResource(user.id, { bytes: new Uint8Array(img), name }, details())).ok).toBe(true);
    }
  });

  it("refuses other types, empty and oversized files, and stores nothing", async () => {
    const user = await createTestUser("b@example.com");
    const refuse = (name: string, bytes: Uint8Array) => createFileResource(user.id, { bytes, name }, details());
    expect(await refuse("drawing.svg", text("<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>"))).toEqual({ ok: false, reason: "wrong-type" });
    expect(await refuse("notes.txt", new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toEqual({ ok: false, reason: "wrong-type" });
    expect(await refuse("page.html", text("<html><script>alert(1)</script>"))).toEqual({ ok: false, reason: "wrong-type" });
    expect(await refuse("slides.pptx", text("PK\x03\x04....ppt/presentation.xml"))).toEqual({ ok: false, reason: "wrong-type" });
    expect(await refuse("empty.pdf", new Uint8Array())).toEqual({ ok: false, reason: "missing" });
    const big = new Uint8Array(20 * 1024 * 1024 + 1);
    big.set(text("%PDF-1.4\n"));
    expect(await refuse("big.pdf", big)).toEqual({ ok: false, reason: "too-large" });
    expect(await db.storedFile.count()).toBe(0);
    expect(await db.resource.count()).toBe(0);
  });

  it("keeps the file when reading fails, and lets the student try again", async () => {
    const user = await createTestUser("c@example.com");
    const broken = text("%PDF-1.4\nthis is not really a PDF");
    const r = await upload(user.id, "broken.pdf", broken);
    expect(await readResourceText(user.id, r.id)).toBe("FAILED");
    const entry = (await getResource(user.id, r.id))!;
    expect(entry.textStatus).toBe("FAILED");
    // The original file is still there, byte for byte.
    expect(Buffer.from((await readFileForUser(user.id, entry.file!.id))!.bytes).equals(Buffer.from(broken))).toBe(true);

    expect(await retryReading(user.id, r.id)).toBe(true);
    expect((await getResource(user.id, r.id))!.textStatus).toBe("READING");
    // Can't start twice while it's reading.
    expect(await retryReading(user.id, r.id)).toBe(false);
    expect(await readResourceText(user.id, r.id)).toBe("FAILED");
    expect(await readFileForUser(user.id, entry.file!.id)).not.toBeNull();

    // Missing bytes (e.g. a storage problem) also end as FAILED, not stuck, and the entry stays.
    const gone = await upload(user.id, "gone.txt", text("hello"));
    await fileStorage().delete(await storedKey(gone.id));
    expect(await readResourceText(user.id, gone.id)).toBe("FAILED");
    expect(await getResource(user.id, gone.id)).not.toBeNull();
  });

  it("allows Try again on a read that got stuck, but not on finished or fresh ones", async () => {
    const user = await createTestUser("d@example.com");
    const stuck = await upload(user.id, "a.txt", text("hello"));
    expect(await retryReading(user.id, stuck.id)).toBe(false); // still fresh
    await db.resource.update({ where: { id: stuck.id }, data: { textUpdatedAt: new Date(Date.now() - 11 * 60 * 1000) } });
    expect(await retryReading(user.id, stuck.id)).toBe(true);
    expect(await readResourceText(user.id, stuck.id)).toBe("READ");
    expect(await retryReading(user.id, stuck.id)).toBe(false); // READ
    // Running the reader again does nothing once it's done.
    expect(await readResourceText(user.id, stuck.id)).toBeNull();
  });

  it("renames files, never turns them into another type, and deletes the file with the entry", async () => {
    const user = await createTestUser("e@example.com");
    const r = await upload(user.id, "lecture.pdf", fixture("text.pdf"));
    expect(await updateFileDetails(user.id, r.id, details({ title: "Lecture 1", description: "Intro" }))).toBe(true);
    expect(await getResource(user.id, r.id)).toMatchObject({ title: "Lecture 1", description: "Intro" });
    expect(await updateFileDetails(user.id, r.id, details())).toBe(true);
    expect((await getResource(user.id, r.id))!.title).toBe("lecture");
    const asLink = ResourceFormSchema.parse({ type: "LINK", title: "x", url: "https://example.com", author: "", description: "" });
    expect(await updateResource(user.id, r.id, asLink)).toEqual({ ok: false, reason: "not-found" });
    expect(ResourceFormSchema.safeParse({ type: "FILE", title: "x", url: "", author: "", description: "" }).success).toBe(false);
    // The database refuses a file entry without a file, or with a web address.
    await expect(db.resource.update({ where: { id: r.id }, data: { url: "https://example.com" } })).rejects.toThrow();
    await expect(db.resource.create({ data: { userId: user.id, type: "FILE", title: "x", textStatus: "READ" } })).rejects.toThrow();

    // Found by file name.
    expect((await listResources(user.id, { q: "lecture.pdf" })).map((x) => x.id)).toEqual([r.id]);

    const key = await storedKey(r.id);
    expect(await deleteResource(user.id, r.id)).toBe(true);
    expect(await db.storedFile.count()).toBe(0);
    expect(await fileStorage().get(key)).toBeNull();
  });

  it("links on upload, and saves nothing if a link target isn't the student's", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const space = await createSpace(alice.id, SpaceSchema.parse({ title: "Algorithms", description: "", icon: "code", color: "cobalt" }));
    if (!space.ok) throw new Error("setup");
    const ok = await createFileResource(alice.id, { bytes: fixture("text.pdf"), name: "a.pdf" }, details(), [LinkTargetSchema.parse(`space:${space.id}`)]);
    expect(ok.ok).toBe(true);
    const r = await createFileResource(bob.id, { bytes: fixture("text.pdf"), name: "b.pdf" }, details(), [LinkTargetSchema.parse(`space:${space.id}`)]);
    expect(r).toEqual({ ok: false, reason: "target-not-found" });
    expect(await db.storedFile.count({ where: { userId: bob.id } })).toBe(0);
    expect(await db.resource.count({ where: { userId: bob.id } })).toBe(0);
  });

  it("keeps each student's files to themselves (cross-user)", async () => {
    const alice = await createTestUser("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const r = await upload(alice.id, "private.pdf", text("%PDF-1.4\nbroken"));
    const fileId = (await getResource(alice.id, r.id))!.file!.id;

    expect(await getResource(bob.id, r.id)).toBeNull();
    expect(await listResources(bob.id)).toEqual([]);
    expect(await readFileForUser(bob.id, fileId)).toBeNull();
    expect(await readResourceText(bob.id, r.id)).toBeNull();
    expect(await updateFileDetails(bob.id, r.id, details({ title: "Mine now" }))).toBe(false);
    expect(await linkResource(bob.id, r.id, LinkTargetSchema.parse("space:nope"))).toEqual({ ok: false, reason: "not-found" });
    expect(await deleteResource(bob.id, r.id)).toBe(false);

    await readResourceText(alice.id, r.id);
    expect(await retryReading(bob.id, r.id)).toBe(false);
    expect(await getResource(alice.id, r.id)).toMatchObject({ title: "private", textStatus: "FAILED" });
    expect(await readFileForUser(alice.id, fileId)).not.toBeNull();
  });
});
