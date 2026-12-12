import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { parseDateOnly, toDateTimeLocalValue } from "@/lib/dates";
import { ingestMessage } from "@/modules/inbox/service";
import { getProfile } from "@/modules/profile/service";
import { db } from "@/server/db";
import { env, telegramConfig } from "@/server/env";
import { pendingFiles, recordPendingFiles, saveTelegramFiles } from "./files";
import { isCommand, normalizeMessage, startPayload, type TelegramUpdate } from "./parse";

// Telegram forward-to-bot (docs/ACADEMIC_INBOX.md, I3). The student links their
// Telegram account with a one-time code, then forwards announcements to the
// bot in a private chat. The bot only ever sees what the student sends it:
// group messages are ignored, and it never reads chats on its own.

export const LINK_CODE_MINUTES = 15;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** A new one-time code for /start. Replaces any earlier code. Only the hash is stored. */
export async function createLinkCode(userId: string, now = new Date()) {
  const code = randomBytes(16).toString("base64url");
  const expiresAt = new Date(now.getTime() + LINK_CODE_MINUTES * 60_000);
  await db.telegramLinkCode.upsert({
    where: { userId },
    create: { userId, codeHash: sha256(code), expiresAt },
    update: { codeHash: sha256(code), expiresAt, createdAt: now },
  });
  return { code, expiresAt };
}

export async function getTelegramLink(userId: string) {
  return db.telegramLink.findUnique({ where: { userId }, select: { username: true, linkedAt: true } });
}

export async function unlinkTelegram(userId: string) {
  const { count } = await db.telegramLink.deleteMany({ where: { userId } });
  await db.telegramLinkCode.deleteMany({ where: { userId } });
  return count === 1;
}

type LinkOutcome = "linked" | "invalid-code" | "linked-to-someone-else";

export async function linkWithCode(code: string, telegramUser: { id: number; username?: string }, now = new Date()): Promise<LinkOutcome> {
  const pending = await db.telegramLinkCode.findUnique({ where: { codeHash: sha256(code) } });
  if (!pending || pending.expiresAt <= now) return "invalid-code";
  const telegramUserId = String(telegramUser.id);
  const owner = await db.telegramLink.findUnique({ where: { telegramUserId }, select: { userId: true } });
  if (owner && owner.userId !== pending.userId) return "linked-to-someone-else";
  await db.$transaction([
    db.telegramLink.upsert({
      where: { userId: pending.userId },
      create: { userId: pending.userId, telegramUserId, username: telegramUser.username ?? null, linkedAt: now },
      update: { telegramUserId, username: telegramUser.username ?? null, linkedAt: now },
    }),
    // One-time: the code can't be used again.
    db.telegramLinkCode.delete({ where: { id: pending.id } }),
  ]);
  return "linked";
}

/** What the bot says back. Sent as the webhook's response, so no extra API call is needed. */
export type BotReply = {
  chatId: number;
  text: string;
  /** Work to run after the reply is sent (saving files), so Telegram isn't kept waiting. */
  afterReply?: () => Promise<void>;
};

const HOW_TO_LINK =
  "To use me, link your CoursePilot account first: in CoursePilot open Settings, press “Link Telegram”, and follow the link it gives you.";
const HELP =
  "Forward me announcements from your Telegram channels and groups, or send me any text. I'll add them to your CoursePilot inbox and tell you whether they look relevant to you.\n\n/unlink stops this.";

const RELEVANCE_TEXT = {
  RELEVANT: "Looks relevant to you.",
  NOT_RELEVANT: "Doesn't look like it's for you (it's still in your inbox under All).",
  NEEDS_REVIEW: "Not sure if it's for you, so it's under Needs review.",
} as const;

function inboxLink(id: string) {
  return `${env().BETTER_AUTH_URL.replace(/\/$/, "")}/inbox/${id}`;
}

async function localToday(userId: string, now: Date) {
  const { timezone } = await getProfile(userId);
  return parseDateOnly(toDateTimeLocalValue(now, timezone).slice(0, 10))!;
}

export async function handleUpdate(update: TelegramUpdate, now = new Date()): Promise<BotReply | null> {
  const m = update.message;
  // Private chats with people only. In groups the bot stays silent and stores nothing.
  if (!m || m.chat.type !== "private" || !m.from || m.from.is_bot) return null;
  const reply = (text: string): BotReply => ({ chatId: m.chat.id, text });

  const code = startPayload(m.text);
  if (code) {
    const outcome = await linkWithCode(code, m.from, now);
    if (outcome === "linked") return reply(`Linked to CoursePilot. ${HELP}`);
    if (outcome === "linked-to-someone-else")
      return reply("This Telegram account is already linked to another CoursePilot account. Unlink it there first (Settings, or send /unlink).");
    return reply(`That link has expired or was already used. ${HOW_TO_LINK}`);
  }

  const link = await db.telegramLink.findUnique({ where: { telegramUserId: String(m.from.id) }, select: { userId: true } });
  if (!link) return reply(HOW_TO_LINK);
  const userId = link.userId;

  if (isCommand(m.text, "unlink")) {
    await unlinkTelegram(userId);
    return reply("Unlinked. I won't add anything to your CoursePilot inbox any more.");
  }
  if (isCommand(m.text, "start") || isCommand(m.text, "help")) return reply(HELP);

  const msg = normalizeMessage(m);
  if (!msg.text.trim() && msg.attachments.length === 0) {
    return reply("I can only add text, captions and files for now, so this wasn't added.");
  }

  const result = await ingestMessage(
    userId,
    { kind: "TELEGRAM_FORWARD", ...msg, originalUrl: msg.originalUrl },
    await localToday(userId, now),
  );
  if (result.status === "already-received") return reply(`Already in your inbox: “${result.title}”\n${inboxLink(result.id)}`);

  // Files: rows now, downloads after the reply (O8c).
  const config = telegramConfig();
  const toSave = config && result.sourceMessageId ? await recordPendingFiles(userId, result.sourceMessageId, pendingFiles(msg)) : [];
  const files = !msg.attachments.length || !config
    ? ""
    : toSave.length
      ? "\n\nSaving the file in CoursePilot too. It shows on the announcement in a moment."
      : "\n\nThis file can't be saved in CoursePilot (only PDFs, Word files and photos up to 20 MB), so open the original in Telegram to get it.";
  const out =
    result.status === "merged"
      ? reply(`Already in your inbox: “${result.title}”. I added this as another source.\n${inboxLink(result.id)}${files}`)
      : reply(`Added to your inbox: “${result.title}”\n${RELEVANCE_TEXT[result.relevance]}\n${inboxLink(result.id)}${files}`);
  if (toSave.length && config && result.sourceMessageId) {
    const sourceMessageId = result.sourceMessageId;
    out.afterReply = () => saveTelegramFiles(config, userId, sourceMessageId, toSave);
  }
  return out;
}
