import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createTestUser, resetDatabase } from "../../../tests/db-helpers";
import { channelForward, groupMessage, OTHER_STUDENT, privateChannelFile, start, sticker, update } from "./fixtures/updates";
import { TelegramUpdate } from "./parse";
import { createLinkCode, getTelegramLink, handleUpdate, unlinkTelegram } from "./service";

const handle = (u: unknown, now?: Date) => handleUpdate(TelegramUpdate.parse(u), now);

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function linkedStudent(email = "a@example.com") {
  const user = await createTestUser(email);
  await db.course.create({ data: { userId: user.id, title: "Distributed Systems", code: "CS401" } });
  const { code } = await createLinkCode(user.id);
  expect((await handle(start(code)))?.text).toMatch(/^Linked to CoursePilot/);
  return user;
}

describe("linking", () => {
  it("links with a one-time code and stores only its hash", async () => {
    const user = await createTestUser("a@example.com");
    const { code, expiresAt } = await createLinkCode(user.id, new Date("2026-12-11T10:00:00Z"));
    expect(expiresAt).toEqual(new Date("2026-12-11T10:15:00Z"));
    expect((await db.telegramLinkCode.findFirst())!.codeHash).not.toContain(code);

    const reply = await handle(start(code), new Date("2026-12-11T10:05:00Z"));
    expect(reply?.text).toMatch(/^Linked to CoursePilot/);
    expect(await getTelegramLink(user.id)).toMatchObject({ username: "student_tg" });
    // Used once, then gone.
    expect((await handle(start(code)))?.text).toMatch(/expired or was already used/);
  });

  it("refuses an expired code", async () => {
    const user = await createTestUser("a@example.com");
    const { code } = await createLinkCode(user.id, new Date("2026-12-11T10:00:00Z"));
    expect((await handle(start(code), new Date("2026-12-11T10:16:00Z")))?.text).toMatch(/expired/);
    expect(await getTelegramLink(user.id)).toBeNull();
  });

  it("won't move a Telegram account that another CoursePilot user has linked", async () => {
    await linkedStudent("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const { code } = await createLinkCode(bob.id);
    expect((await handle(start(code)))?.text).toMatch(/already linked to another CoursePilot account/);
    expect(await getTelegramLink(bob.id)).toBeNull();
  });

  it("asks unlinked people to link first and stores nothing", async () => {
    expect((await handle(update({ text: "CS401 exam" }, OTHER_STUDENT)))?.text).toMatch(/link your CoursePilot account first/);
    expect(await db.sourceMessage.count()).toBe(0);
  });

  it("unlinks with /unlink or from Settings", async () => {
    const user = await linkedStudent();
    expect((await handle(update({ text: "/unlink" })))?.text).toMatch(/^Unlinked/);
    expect(await getTelegramLink(user.id)).toBeNull();
    expect(await unlinkTelegram(user.id)).toBe(false);
  });
});

describe("forwarding", () => {
  it("adds a forwarded channel post to the inbox with its link, and says whether it's relevant", async () => {
    const user = await linkedStudent();
    const reply = await handle(channelForward("CS401 assignment 2 is due 15 December 2026"));
    expect(reply?.text).toMatch(/^Added to your inbox: “CS401 assignment 2 is due 15 December 2026”\nLooks relevant to you\.\nhttp:\/\/localhost:3000\/inbox\//);

    const a = await db.announcement.findFirstOrThrow({ where: { userId: user.id }, include: { messages: true, courses: true } });
    expect(a).toMatchObject({ relevance: "RELEVANT", category: "ASSIGNMENT" });
    expect(a.publishedAt.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(a.messages[0]).toMatchObject({
      kind: "TELEGRAM_FORWARD",
      externalId: "channel:-1001234567890:42",
      sourceLabel: "Telegram: AAU CS Department",
      originalUrl: "https://t.me/aau_cs/42",
    });
    expect(a.courses).toHaveLength(1);
  });

  it("doesn't store the same channel post twice", async () => {
    await linkedStudent();
    await handle(channelForward("Exam moved", 50));
    expect((await handle(channelForward("Exam moved", 50)))?.text).toMatch(/^Already in your inbox: “Exam moved”/);
    expect(await db.sourceMessage.count()).toBe(1);
  });

  it("attaches the same text from another source to the existing announcement", async () => {
    await linkedStudent();
    await handle(channelForward("Exam moved to Monday", 60));
    expect((await handle(update({ text: "exam moved to  monday" })))?.text).toMatch(/I added this as another source/);
    expect(await db.announcement.count()).toBe(1);
    expect(await db.sourceMessage.count()).toBe(2);
  });

  it("records a file's name without downloading it, and matches the course from the file name", async () => {
    const user = await linkedStudent();
    const reply = await handle(privateChannelFile());
    expect(reply?.text).toMatch(/Files aren't saved in CoursePilot yet/);
    const msg = await db.sourceMessage.findFirstOrThrow({ where: { userId: user.id }, include: { announcement: { include: { courses: true } } } });
    expect(msg.attachments).toEqual([{ kind: "document", fileName: "CS401_Lecture3.pdf", mimeType: "application/pdf", sizeBytes: 1_234_567 }]);
    expect(msg.announcement.relevance).toBe("RELEVANT");
  });

  it("ignores group chats and explains what it can't add", async () => {
    await linkedStudent();
    expect(await handle(groupMessage("CS401 exam"))).toBeNull();
    expect((await handle(sticker()))?.text).toMatch(/only add text, captions and files/);
    expect(await db.sourceMessage.count()).toBe(0);
  });

  it("puts each student's forwards only in their own inbox (cross-user)", async () => {
    const alice = await linkedStudent("alice@example.com");
    const bob = await createTestUser("bob@example.com");
    const { code } = await createLinkCode(bob.id);
    await handle(start(code, OTHER_STUDENT));

    await handle(update({ text: "Alice's note" }));
    await handle(update({ text: "Bob's note" }, OTHER_STUDENT));
    expect((await db.announcement.findMany({ where: { userId: alice.id } })).map((a) => a.title)).toEqual(["Alice's note"]);
    expect((await db.announcement.findMany({ where: { userId: bob.id } })).map((a) => a.title)).toEqual(["Bob's note"]);
  });
});
