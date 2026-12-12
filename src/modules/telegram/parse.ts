import * as z from "zod";

// Turns Telegram Bot API updates into CoursePilot's normalized message shape.
// Only the fields CoursePilot uses are read; everything else is ignored.
// Reference: https://core.telegram.org/bots/api#message and #messageorigin

const Chat = z.object({
  id: z.number(),
  type: z.string(),
  title: z.string().optional(),
  username: z.string().optional(),
});
const User = z.object({
  id: z.number(),
  is_bot: z.boolean(),
  first_name: z.string(),
  username: z.string().optional(),
});
const FileInfo = z.object({
  file_id: z.string().optional(),
  file_name: z.string().optional(),
  mime_type: z.string().optional(),
  file_size: z.number().optional(),
});
const Origin = z.discriminatedUnion("type", [
  z.object({ type: z.literal("channel"), date: z.number(), chat: Chat, message_id: z.number() }),
  z.object({ type: z.literal("chat"), date: z.number(), sender_chat: Chat }),
  z.object({ type: z.literal("user"), date: z.number(), sender_user: User }),
  z.object({ type: z.literal("hidden_user"), date: z.number() }),
]);

export const TelegramMessage = z.object({
  message_id: z.number(),
  date: z.number(),
  chat: Chat,
  from: User.optional(),
  text: z.string().optional(),
  caption: z.string().optional(),
  forward_origin: Origin.optional(),
  document: FileInfo.optional(),
  video: FileInfo.optional(),
  audio: FileInfo.optional(),
  photo: z.array(z.object({ file_id: z.string().optional(), file_size: z.number().optional() })).optional(),
});
export type TelegramMessage = z.infer<typeof TelegramMessage>;

export const TelegramUpdate = z.object({
  update_id: z.number(),
  message: TelegramMessage.optional(),
});
export type TelegramUpdate = z.infer<typeof TelegramUpdate>;

export type NormalizedTelegramMessage = {
  externalId: string;
  sourceLabel: string;
  originalUrl: string | null;
  text: string;
  postedAt: Date;
  attachments: { kind: string; fileName: string | null; mimeType: string | null; sizeBytes: number | null }[];
  /**
   * Telegram's id for each attachment, by position, so the bot can download it
   * (O8c). Only useful together with the bot token; never stored.
   */
  telegramFileIds: (string | null)[];
};

/** Link to a channel post. Public channels have a username; private ones use t.me/c/<id>, which only opens for members. */
export function channelPostUrl(chat: { id: number; username?: string }, messageId: number): string | null {
  if (chat.username) return `https://t.me/${chat.username}/${messageId}`;
  const id = String(chat.id);
  return id.startsWith("-100") ? `https://t.me/c/${id.slice(4)}/${messageId}` : null;
}

export function normalizeMessage(m: TelegramMessage): NormalizedTelegramMessage {
  const origin = m.forward_origin;
  let externalId = `chat:${m.chat.id}:${m.message_id}`;
  let sourceLabel = "Telegram: sent to the bot";
  let originalUrl: string | null = null;

  if (origin?.type === "channel") {
    // The same channel post forwarded twice has the same ID, so it's stored once.
    externalId = `channel:${origin.chat.id}:${origin.message_id}`;
    sourceLabel = `Telegram: ${origin.chat.title ?? "a channel"}`;
    originalUrl = channelPostUrl(origin.chat, origin.message_id);
  } else if (origin?.type === "chat") {
    sourceLabel = `Telegram: ${origin.sender_chat.title ?? "a group"}`;
  } else if (origin) {
    sourceLabel = "Telegram: forwarded message";
  }

  const attachments: NormalizedTelegramMessage["attachments"] = [];
  const telegramFileIds: (string | null)[] = [];
  for (const kind of ["document", "video", "audio"] as const) {
    const f = m[kind];
    if (f) {
      attachments.push({ kind, fileName: f.file_name ?? null, mimeType: f.mime_type ?? null, sizeBytes: f.file_size ?? null });
      telegramFileIds.push(f.file_id ?? null);
    }
  }
  if (m.photo?.length) {
    // Telegram sends each photo in several sizes, smallest first; keep the largest.
    const largest = m.photo[m.photo.length - 1];
    attachments.push({ kind: "photo", fileName: null, mimeType: "image/jpeg", sizeBytes: largest.file_size ?? null });
    telegramFileIds.push(largest.file_id ?? null);
  }

  return {
    externalId,
    sourceLabel,
    originalUrl,
    text: m.text ?? m.caption ?? "",
    postedAt: new Date((origin?.date ?? m.date) * 1000),
    attachments,
    telegramFileIds,
  };
}

/** "/start abc" or "/start@CoursePilotBot abc" -> "abc". Null for anything else. */
export function startPayload(text: string | undefined): string | null {
  const match = /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{1,64})\s*$/.exec(text ?? "");
  return match ? match[1] : null;
}

export function isCommand(text: string | undefined, command: string): boolean {
  return new RegExp(`^/${command}(?:@\\w+)?\\s*$`).test(text ?? "");
}
