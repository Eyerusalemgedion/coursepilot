# Setting up the CoursePilot Telegram bot

Students forward announcements to a Telegram bot, and CoursePilot adds them to their Inbox (Academic Inbox I3, see `ACADEMIC_INBOX.md`). This page is for the person running CoursePilot. Students don't need it; they use **Settings → Connected sources → Link Telegram**.

The bot only sees messages people send it in a private chat. It ignores groups, can't read channels or chats by itself, and stores nothing for people who haven't linked a CoursePilot account.

## 1. Create the bot (about 2 minutes, in Telegram)

1. Open a chat with [@BotFather](https://t.me/BotFather) (check the blue verified tick).
2. Send `/newbot`, pick a display name (e.g. "CoursePilot") and a username ending in `bot` (e.g. `CoursePilotInboxBot`).
3. BotFather replies with a **token** like `123456789:AA...`. Treat it like a password: anyone with it controls the bot. Never commit it or paste it into chats.
4. Optional: `/setdescription` and `/setuserpic` to make it look friendly. Leave **group privacy** on (the default).

## 2. Configure CoursePilot

Add to `.env` (local) or your host's environment variables (production):

```bash
TELEGRAM_BOT_TOKEN="123456789:AA..."          # from BotFather
TELEGRAM_BOT_USERNAME="CoursePilotInboxBot"   # without @
TELEGRAM_WEBHOOK_SECRET="..."                 # generate: openssl rand -hex 32
```

All three or none. Without them, CoursePilot works normally and Settings says Telegram isn't set up. `src/server/env.ts` checks the format at startup.

## 3a. Local development: polling

Telegram can't reach `localhost`, so a small script asks Telegram for new messages and passes each one to your local webhook route, exactly as Telegram would:

```bash
npm run dev            # terminal 1
npm run telegram:poll  # terminal 2
```

Then in CoursePilot: Settings → Link Telegram → open the bot → Start → forward a message. The script removes any webhook on the bot, because Telegram allows either polling or a webhook, not both.

## 3b. Production: webhook

Once CoursePilot is deployed on an `https://` address (`BETTER_AUTH_URL`):

```bash
npm run telegram:webhook
```

This calls `setWebhook` with `<BETTER_AUTH_URL>/api/telegram/webhook`, your secret and `allowed_updates: ["message"]`, and sets the bot's command menu (/help, /unlink). Telegram then sends every message to that URL with the header `X-Telegram-Bot-Api-Secret-Token`. CoursePilot rejects requests without the right secret (401).

## How it works

```mermaid
sequenceDiagram
  participant S as Student
  participant T as Telegram
  participant C as CoursePilot /api/telegram/webhook
  S->>C: Settings → Link Telegram (one-time code, 15 min)
  S->>T: Opens t.me/<bot>?start=<code>, presses Start
  T->>C: update "/start <code>" + secret header
  C-->>T: reply "Linked" (sendMessage in the response body)
  S->>T: Forwards a channel post to the bot
  T->>C: update with forward_origin (channel, message_id)
  C->>C: ingestMessage → inbox (original kept, link t.me/<channel>/<id>)
  C-->>T: reply "Added to your inbox … Looks relevant to you"
```

- **Replies** are returned as a Bot API call in the webhook response (Telegram supports this), so the server never calls Telegram itself.
- **Duplicates:** a channel post has a stable ID (`channel:<chat id>:<message id>`), so forwarding it twice stores it once. The same text from another source is added to the existing announcement as an extra source.
- **Files:** PDFs, Word files (.docx) and photos up to 20 MB are saved privately in CoursePilot right after the bot answers (Telegram doesn't let bots download bigger files). The text of PDFs and Word files is read without AI and used to sort the announcement; photos and scanned PDFs can't be read until AI is set up. Video, audio and other files are listed with their name and size only, so open the original in Telegram to get them.
- **Links:** public channels get `https://t.me/<username>/<id>`. Private channels get `https://t.me/c/<id>/<id>`, which only opens for members. Forwards from people who hide their account have no link.
- **Unlinking:** `/unlink` in the bot or the button in Settings. Announcements already in the inbox stay there.
