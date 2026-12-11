// Sample updates in the shape the Telegram Bot API sends them
// (https://core.telegram.org/bots/api#update). Names and IDs are made up.

export const STUDENT = { id: 777000111, is_bot: false, first_name: "Student", username: "student_tg" };
export const OTHER_STUDENT = { id: 777000222, is_bot: false, first_name: "Other" };
const privateChat = (user: { id: number; first_name: string }) => ({ id: user.id, type: "private", first_name: user.first_name });

let nextId = 1000;
export function update(message: Record<string, unknown>, from: typeof STUDENT | typeof OTHER_STUDENT = STUDENT) {
  nextId += 1;
  return {
    update_id: nextId,
    message: { message_id: nextId, date: 1_797_000_000, chat: privateChat(from), from, ...message },
  };
}

export const start = (code: string, from: typeof STUDENT | typeof OTHER_STUDENT = STUDENT) => update({ text: `/start ${code}` }, from);

/** A post forwarded from a public channel. */
export const channelForward = (text: string, messageId = 42) =>
  update({
    text,
    forward_origin: {
      type: "channel",
      date: 1_796_900_000, // 2026-12-10
      chat: { id: -1001234567890, type: "channel", title: "AAU CS Department", username: "aau_cs" },
      message_id: messageId,
    },
  });

/** A PDF with a caption, forwarded from a private channel (no username). */
export const privateChannelFile = () =>
  update({
    caption: "Lecture 3 slides",
    document: { file_id: "BQAC", file_unique_id: "AgAD", file_name: "CS401_Lecture3.pdf", mime_type: "application/pdf", file_size: 1_234_567 },
    forward_origin: {
      type: "channel",
      date: 1_796_900_000,
      chat: { id: -1009876543210, type: "channel", title: "CS401 class" },
      message_id: 7,
    },
  });

/** Forwarded from a person who hides their account. */
export const hiddenUserForward = (text: string) =>
  update({ text, forward_origin: { type: "hidden_user", date: 1_796_900_000, sender_user_name: "Someone" } });

export const groupMessage = (text: string) => ({
  update_id: 99,
  message: { message_id: 5, date: 1_797_000_000, chat: { id: -100555, type: "supergroup", title: "Class group" }, from: STUDENT, text },
});

export const sticker = () => update({ sticker: { file_id: "x" } });
