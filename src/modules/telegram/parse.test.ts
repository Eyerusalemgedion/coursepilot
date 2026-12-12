import { describe, expect, it } from "vitest";
import { channelForward, hiddenUserForward, privateChannelFile, update } from "./fixtures/updates";
import { channelPostUrl, isCommand, normalizeMessage, startPayload, TelegramUpdate } from "./parse";

const message = (u: unknown) => TelegramUpdate.parse(u).message!;

describe("normalizeMessage", () => {
  it("keeps a public channel post's link, title, date and a stable ID", () => {
    const m = normalizeMessage(message(channelForward("CS401 exam on Friday", 42)));
    expect(m).toEqual({
      externalId: "channel:-1001234567890:42",
      sourceLabel: "Telegram: AAU CS Department",
      originalUrl: "https://t.me/aau_cs/42",
      text: "CS401 exam on Friday",
      postedAt: new Date(1_796_900_000 * 1000),
      attachments: [],
      telegramFileIds: [],
    });
    // Forwarding the same post again gives the same ID.
    expect(normalizeMessage(message(channelForward("CS401 exam on Friday", 42))).externalId).toBe(m.externalId);
  });

  it("uses the caption and lists files without downloading them", () => {
    const m = normalizeMessage(message(privateChannelFile()));
    expect(m.text).toBe("Lecture 3 slides");
    expect(m.originalUrl).toBe("https://t.me/c/9876543210/7");
    expect(m.attachments).toEqual([{ kind: "document", fileName: "CS401_Lecture3.pdf", mimeType: "application/pdf", sizeBytes: 1_234_567 }]);
  });

  it("has no link for hidden senders or text typed to the bot", () => {
    expect(normalizeMessage(message(hiddenUserForward("Hi")))).toMatchObject({ originalUrl: null, sourceLabel: "Telegram: forwarded message" });
    expect(normalizeMessage(message(update({ text: "typed" })))).toMatchObject({ originalUrl: null, sourceLabel: "Telegram: sent to the bot" });
  });

  it("builds no link for a chat that isn't a channel or supergroup", () => {
    expect(channelPostUrl({ id: 12345 }, 1)).toBeNull();
  });
});

describe("commands", () => {
  it("reads the /start code, with or without the bot's name", () => {
    expect(startPayload("/start abc_DEF-123")).toBe("abc_DEF-123");
    expect(startPayload("/start@CoursePilotBot abc")).toBe("abc");
    expect(startPayload("/start")).toBeNull();
    expect(startPayload("please /start abc")).toBeNull();
    expect(startPayload("/start a b")).toBeNull();
  });

  it("recognizes bare commands only", () => {
    expect(isCommand("/unlink", "unlink")).toBe(true);
    expect(isCommand("/unlink@CoursePilotBot", "unlink")).toBe(true);
    expect(isCommand("/unlink now", "unlink")).toBe(false);
  });
});
