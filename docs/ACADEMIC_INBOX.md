# Academic Inbox — Audit, Research and Plan

> **Status: Approved 2026-12-11. I1 and I3 are built** (see §11 and §12); everything else is planned. `DEVELOPMENT_ROADMAP.md` (section "Phase 2B") is the up-to-date status list.
>
> _Written 2026-12-11. API facts were checked against the official docs linked in section 4 on that date; platforms change, so re-check a source before building its connector._

## 1. What Academic Inbox is, in one paragraph

Students get academic news from many places: Telegram channels and groups, Gmail or Outlook, Moodle, Google Classroom and university websites. Academic Inbox collects announcements **from sources the student has explicitly authorized**, keeps the original untouched, works out what it is about (course, audience, dates, category), decides whether it is relevant to *this* student using their Academic Hub data, and shows it in one calm list. When an announcement contains something to do (a deadline, an exam date, a new lecture PDF), CoursePilot **suggests** a task, calendar entry or library item, and the student confirms it. Nothing is hidden for good, nothing is invented, and every relevance decision shows its reason.

## 2. Audit: where CoursePilot is today (develop @ `67447b3`)

| Area | What exists | What Inbox needs from it |
|---|---|---|
| Auth (Phase 1) | Better Auth, email + password, `requireUser()`, Profile with time zone and `aiAutonomy` | Session user for every query. Later: OAuth sign-in to Google/Microsoft for email/Classroom (Better Auth can link accounts). |
| Academic Hub (Phase 2) | `Term`, `Course` (with `code`), `Assignment`, `Assessment`, `AssessmentResult`, `Task`, calendar view | Courses and course codes are the strongest relevance signal. Suggested actions create Tasks, Assignments, Assessments. |
| Academic profile | **Now on develop** (2.1/2.2, ADR-016): Institution, Program, AcademicYear, with `Program` with `faculty`, `department` and `yearOfStudy`, plus `getAcademicProfile(userId)` in `src/modules/studies/service.ts` returning only fields the student filled in. | Audience matching ("4th-year Computer Science") needs institution, department/program and current year of study. |
| Library + storage (Phase 3) | **Not built**: no `Resource`, no object storage, no upload | Attachments must be stored somewhere and saved as Library resources. |
| Background jobs | **Not built**; job runner decision was deferred to Phase 3 (SYSTEM_ARCHITECTURE §8) | Syncing, file downloads and AI processing cannot run inside a page request. |
| AI (Phase 5) | **Not built**: no `AIService`, no `AIAction` table (designed in ADR-008/009) | Classification, extraction, summaries, and the approval flow for suggestions. |
| Deployment (Phase 6) | Not deployed | A Telegram webhook and OAuth redirects need a public HTTPS URL. Local development can use polling instead. |
| Navigation | `src/lib/navigation.ts` lists sections as `available` / `planned` | Add "Inbox" as `planned` until the first real increment ships. |

### Conflicts with the current plan (and how to resolve them)

1. **MVP scope says "automatic external integrations (LMS, Google Calendar)" are out** (`PRODUCT_REQUIREMENTS.md` §6). Academic Inbox brings integrations in. Resolution: add Inbox as its own track ("Phase 2B") with a clear order, and keep each connector a separate, optional increment. The PRD is updated to say so.
2. **Phase order.** Inbox needs small parts of Phase 3 (storage, jobs, a minimal Resource) and Phase 5 (`AIService`, `AIAction`). Resolution: pull those *foundations* forward when the Inbox increment that needs them starts, build them as the general versions the roadmap already describes, and mark them done there. No Inbox-only copies.
3. **Background jobs decision is due earlier** than Phase 3. Resolution: proposed ADR-021 (Postgres job table + a worker process).
4. **"Every private table has `userId`".** A Telegram channel that many students follow could be stored once and shared. Resolution (ADR-020): start strictly per-user. Every row, including raw source messages, belongs to one user. Sharing is a possible later optimization that needs its own ADR and privacy review.
5. **AI proposals.** ADR-008 already says AI writes `AIAction` proposals. Inbox suggestions use the same table instead of a new `AnnouncementAction`, so there is one approval inbox for the whole app.
6. **Secrets.** Today `env.ts` has only database and auth secrets. Connectors add a bot token, OAuth client secrets and an encryption key for stored user tokens (ADR-023).

## 3. Design principles for this feature

- **Explicit authorization only.** CoursePilot sees a message only if the student forwarded it, connected an account with OAuth, or a channel/group admin added the CoursePilot bot. No user-account scraping, no logging in as the student to a portal, no bypassing logins or anti-bot measures.
- **Original first, interpretation second.** The raw message (`SourceMessage`) is stored as received and never edited. Everything CoursePilot works out (title, summary, course, audience, dates) is stored separately, labelled as *stated* (found in the text, with the quote) or *inferred* (guessed, with confidence), and can be corrected by the student.
- **Never hide for good.** Relevance has three states: *Relevant*, *Not for me*, *Needs review*. Uncertain items go to *Needs review*, not to the bin.
- **Suggest, don't change.** Tasks, calendar entries, deadline changes and library items are proposals until the student confirms. A changed deadline shows old vs. new before anything is saved.
- **Honest connectors.** A connector shows in Settings as "Available", "Coming later", or "Needs your institution's approval". No button pretends to connect something that isn't built.
- **Calm UI.** A list grouped by what matters (deadlines, exams, materials), not an endless feed. Read/unread and save, no likes or counts.

## 4. Research: what each source really allows

Each source is a separate **connector**. They are not equal, so the plan treats them differently.

### 4.1 Telegram (bot)

How bots work, from the official docs:
- **Private chat with the bot:** a bot receives every message a user sends it, including **forwarded** messages. A forwarded message carries `forward_origin`; for a channel post this is `MessageOriginChannel` with the original `chat`, `message_id`, `date` and optional `author_signature`. For a *public* channel we can rebuild the link `https://t.me/<channel username>/<message_id>`; a private channel link (`t.me/c/...`) opens only for members, and a forward from a user who hides their account (`MessageOriginHiddenUser`) has no link at all. [Bot API](https://core.telegram.org/bots/api), [MessageOriginChannel fields](https://docs.rs/tgbot/latest/tgbot/types/struct.MessageOriginChannel.html)
- **Groups and privacy mode:** privacy mode is **on by default**. With it on, a bot in a group only receives commands addressed to it, replies to its own messages, and service messages. Bots added **as admins** receive all messages. Turning privacy mode off means the bot sees every message (and must be re-added). Telegram recommends keeping it on unless strictly necessary. [Bot features: privacy mode](https://core.telegram.org/bots/features)
- **Channels:** bots receive all posts from channels they are a member of, but a bot can only be added to a channel **as an administrator**. Most students are not admins of their university's channels. [Bots FAQ](https://core.telegram.org/bots/faq), [example of the admin-only rule](https://sendpulse.com/en/knowledge-base/chatbot/telegram/add-chatbot-telegram-channel-group)
- **No history:** the Bot API has no method to read past messages of a group or channel. A bot only sees what arrives after it joins.
- **Files:** a bot can download files **up to 20 MB** with `getFile`; larger files need a self-hosted Bot API server. Bots can send up to 50 MB. [Bots FAQ](https://core.telegram.org/bots/faq)
- **Delivery:** either a webhook (Telegram calls our HTTPS URL; we verify the `X-Telegram-Bot-Api-Secret-Token` header) or polling with `getUpdates` (updates are kept at most 24 hours). [Bot API](https://core.telegram.org/bots/api)
- **Other bots:** bots generally don't see other bots' messages, so announcements re-posted by another bot in a group may be invisible. [Bots FAQ](https://core.telegram.org/bots/faq)

**What this means for CoursePilot**
- **Forward-to-bot works for every student, today, with no admin.** The student links their Telegram to CoursePilot once (a one-time code in a `t.me/<bot>?start=<code>` link), then forwards any announcement to the bot. This is the right first connector.
- **Automatic collection works only where an admin adds the bot.** That is realistic for a class representative's group or a department that opts in, not for every university channel. In groups the bot should stay in privacy mode unless the group admin deliberately makes it an admin, because otherwise it would read classmates' personal chat. When the bot is in a shared channel, it may only deliver posts to CoursePilot users who are members of that chat; the bot can check membership with `getChatMember`. This is a later increment and needs a privacy note shown to the group admin.
- **We never use a Telegram user account (MTProto "userbot")** to read channels on the student's behalf. That would read private groups as the student, which the brief rules out.

### 4.2 Gmail
- Reading message bodies needs `gmail.readonly`, which Google classes as a **restricted** scope (even `gmail.metadata`, headers only, is restricted). [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
- An app that stores or sends restricted-scope data through its own server must pass **restricted scope verification plus an annual third-party security assessment (CASA)**. Exceptions: personal use, an app in "Testing" status with listed test users (capped number of users, refresh tokens expire sooner), or internal-only use. [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- University Google Workspace admins can also block unconfigured third-party apps (see 4.5).

**Meaning:** Gmail OAuth is fine for development and a small test group, but a public launch needs a security assessment that costs time and money. **A lower-friction first step is email forwarding:** each student gets a private CoursePilot address and sets a Gmail/Outlook filter (e.g. "from @university.edu") to forward matching mail. No mailbox access at all, and the student controls exactly what is sent. This needs an inbound-email provider (decided when built).

### 4.3 Outlook / Microsoft 365
- Microsoft Graph with the **delegated** `Mail.Read` permission reads only the signed-in user's own mailbox. Microsoft recommends delegated permissions and least privilege. [Graph permissions overview](https://learn.microsoft.com/en-za/graph/permissions-overview)
- Users can normally consent for their own data, but "even when admin consent isn't required for a permission by default, your organization's policies may still restrict user consent." Many universities require admin approval for third-party apps, so a student may see "Need admin approval". [same page](https://learn.microsoft.com/en-za/graph/permissions-overview), [a student project hitting this](https://techcommunity.microsoft.com/discussions/officegraph/getting-403-unauthorized-on-graph-api-mail-access-school-project-with-consent-gi/4425817)
- Delegated permissions work for personal Microsoft accounts too, where supported.

**Meaning:** Outlook OAuth is technically simpler than Gmail (no paid assessment), but whether it works depends on each university's tenant policy. The UI must show "Your institution needs to approve CoursePilot" honestly when consent is blocked. Forwarding (4.2) works here as well.

### 4.4 Moodle
- Moodle exposes a REST web service API (`/webservice/rest/server.php?wstoken=...&wsfunction=...&moodlewsrestformat=json`). A client gets a token from `/login/token.php` with username, password and a service short name. [Creating a web service client](https://docs.moodle.org/dev/Creating_a_web_service_client)
- The built-in "Mobile web services" service (used by the official Moodle app) is **enabled by default on HTTPS sites**, but an admin can turn it off, and Moodle's own docs say to enable it only for the official app or a third-party app that requires it. [Mobile web services](https://docs.moodle.org/503/en/Mobile_web_services)
- Sites that log in through SSO (Microsoft, Google, Shibboleth) don't accept a username/password at `login/token.php`; the official app uses a special browser launch flow for them.
- **Calendar export:** every Moodle user can create a calendar URL (`.ics`, with a personal `authtoken`) that includes their course events and deadlines; Google Calendar and Outlook can subscribe to it. [Using Calendar](https://docs.moodle.org/503/en/Using_Calendar)

**Meaning:** the most reliable, official, low-risk Moodle source is the **calendar export URL**: the student pastes it once, CoursePilot fetches it on a schedule, and assignment and quiz deadlines appear as suggestions. It covers deadlines, not forum announcements. Reading course announcements (forums) needs a web service token, which means asking for the student's Moodle password (we would exchange it for a token and never store the password) and only works on non-SSO sites with mobile services enabled. That is a later, per-institution increment, and it should be checked against the institution's terms of use first.

### 4.5 Google Classroom
- Read-only scopes a student needs: `classroom.courses.readonly`, `classroom.announcements.readonly`, `classroom.coursework.me.readonly`, `classroom.courseworkmaterials.readonly`. [Classroom auth guide](https://developers.google.com/workspace/classroom/guides/auth), [announcements.list](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.announcements/list)
- Google Workspace for Education admins control third-party app access. An unconfigured app can fail with `access_not_configured` or `admin_policy_enforced`; users designated under 18 are blocked until an admin reviews the app. Every app needs OAuth verification, which can take weeks. [Access control enhancements](https://developers.google.com/classroom/best-practices/access-control-enhancements)

**Meaning:** works well where the school allows it; the UI must explain admin blocks plainly. Build after the Google OAuth groundwork from email.

### 4.6 University websites and portals
- Prefer, in order: an official API, an RSS/Atom feed, an iCal feed, then a **public** news page. Respect `robots.txt` ([RFC 9309](https://www.rfc-editor.org/rfc/rfc9309)), send a clear User-Agent, cache with conditional requests, and poll rarely (hours, not minutes).
- **Never** log in to a student portal with the student's password, solve CAPTCHAs or get around rate limits. If a portal has no feed or API, the honest answer is forward-to-bot or forward-by-email.
- Each site is a small adapter added on request ("add my university's news feed"), not a general crawler.

### 4.7 Summary table

| Source | Works without anyone's admin? | Main limit | Recommended first approach |
|---|---|---|---|
| Telegram channel/group | Forwarding: yes. Auto: no (bot must be admin, or privacy mode) | No history; 20 MB file download | Forward-to-bot |
| Gmail | Forwarding: yes. OAuth: only in testing mode | Restricted scope → annual security assessment for launch | Forwarding address, OAuth later |
| Outlook | Forwarding: yes. OAuth: depends on university tenant | Admin consent may be required | Forwarding address, OAuth later |
| Moodle | Calendar URL: yes. API: depends on site settings and SSO | Password-to-token, SSO sites | Calendar `.ics` URL |
| Google Classroom | Depends on school admin | Verification; admin may block | OAuth (later) |
| University sites | Yes, for public pages and feeds | No feed on many sites; robots rules | RSS/iCal/public page adapter, on request |

## 5. Proposed data model

Reuse first: `Course`, `Term`, `Assignment`, `Assessment`, `Task` (Phase 2), the planned `Institution`/`Program`/`AcademicYear` (2.1/2.2), `Resource` (Library, 3.4) and `AIAction` (5.5). New tables below. **Every table has `userId`** (ADR-020). Names follow the brief where it helps; changes from the brief are explained.

| Table | Purpose | Key fields | Notes |
|---|---|---|---|
| *(no `IntegrationProvider` table)* | — | — | Providers are code, not data: a `SourceKind` enum (`MANUAL`, `TELEGRAM_FORWARD`, `TELEGRAM_CHAT`, `EMAIL_FORWARD`, `GMAIL`, `OUTLOOK`, `MOODLE_CALENDAR`, `MOODLE_API`, `CLASSROOM`, `WEB_FEED`) plus a registry in `src/modules/inbox/connectors/`. A table would just mirror the code. |
| **SourceConnection** (brief: UserIntegration) | One account or link the student connected | `userId`, `kind`, `status` (`ACTIVE`/`NEEDS_REAUTH`/`BLOCKED_BY_INSTITUTION`/`DISABLED`/`ERROR`), `label`, `externalAccountId?`, `credentialsEncrypted?` (bytes), `scopes[]`, `lastSyncAt?`, `lastSuccessAt?`, `lastError?`, `cursor?` (JSON, e.g. Gmail historyId) | Unique `(userId, kind, externalAccountId)`. Tokens encrypted (ADR-023). Disconnect deletes credentials immediately. |
| **ConnectedSource** | A specific channel, chat, mailbox folder/label, Moodle site, Classroom course or feed inside a connection | `userId`, `connectionId`, `externalId`, `title`, `included` (bool), `courseId?` (default course for its messages) | Unique `(connectionId, externalId)`. The "choose which channels/courses to include" setting. |
| **SourceMessage** | The original, exactly as received. Never edited. | `userId`, `sourceId`, `externalId`, `postedAt`, `receivedAt`, `authorLabel?`, `text`, `html?`, `originalUrl?`, `contentHash`, `raw` (JSON, trimmed) | Unique `(sourceId, externalId)` makes re-syncs idempotent. Index `(userId, contentHash)` for duplicate detection. |
| **Announcement** | The student's inbox item: one per real-world notice | `userId`, `primaryMessageId`, `title`, `summary?`, `category`, `relevance` (`RELEVANT`/`NOT_RELEVANT`/`NEEDS_REVIEW`), `relevanceSetBy` (`SYSTEM`/`USER`), `relevanceReasons` (JSON list), `readAt?`, `savedAt?`, `publishedAt` | Several `SourceMessage`s can point to one Announcement (`SourceMessage.announcementId`) when the same notice arrives from Telegram and email: that is the duplicate handling. Never deleted by the system. |
| **AnnouncementField** (brief: AnnouncementClassification + AnnouncementAudience) | Each extracted fact | `userId`, `announcementId`, `name` (`COURSE_CODE`, `COURSE_NAME`, `INSTITUTION`, `DEPARTMENT`, `PROGRAM`, `YEAR`, `SEMESTER`, `AUDIENCE`, `CATEGORY`, `DATE`, `DEADLINE`, `EXAM`, ...), `value`, `provenance` (`STATED`/`INFERRED`/`USER`), `evidence?` (the exact quote), `confidence?`, `extractor` (`rules@1`, `ai:<model>`), `supersededAt?` | One row per fact keeps the audit trail: a correction adds a `USER` row and marks the old one superseded instead of overwriting it. Audience is just fields named `AUDIENCE`/`YEAR`/`PROGRAM`, so no separate table is needed. |
| **AnnouncementCourse** | Link to the student's own courses | `userId`, `announcementId`, `courseId`, `reason` (e.g. "course code CS401 matches your course"), `setBy` | Unique `(announcementId, courseId)`. Service checks the course belongs to the same user. |
| **AnnouncementAttachment** | A file or link in the message | `userId`, `messageId`, `kind` (`FILE`/`LINK`/`IMAGE`), `fileName?`, `mimeType?`, `sizeBytes?`, `sha256?`, `externalRef`, `status` (`PENDING`/`STORED`/`TOO_LARGE`/`UNSUPPORTED`/`INACCESSIBLE`/`FAILED`), `resourceId?` | `sha256` + `Resource` reuse avoids saving the same PDF twice. `INACCESSIBLE` is shown honestly ("we couldn't open this link"). |
| **AIAction** (planned in ADR-008) | Suggested task/event/assignment/deadline change/library item | as designed, plus `sourceType = ANNOUNCEMENT`, `sourceId`, `payload` with `before`/`after` for changes | One approval list for the app. A deadline change stores the previous value, so the change is visible and reversible. |
| **Job** (brief: SyncJob; generalises planned ResourceProcessingJob) | Background work | `userId`, `type` (`SYNC_SOURCE`, `INGEST_MESSAGE`, `DOWNLOAD_ATTACHMENT`, `CLASSIFY`, ...), `payload`, `status`, `attempts`, `runAfter`, `lastError?`, `lockedAt?` | One job table for the whole app (ADR-021). Retries with backoff; rate-limit friendly via `runAfter`. |
| **TelegramLink** | Telegram user ↔ CoursePilot user | `userId` (unique), `telegramUserId` (unique), `linkedAt` | Created by the one-time `/start` code. Unlinking deletes it. |

Indexes worth noting: `Announcement (userId, relevance, publishedAt DESC)` for the main list, `(userId, readAt)` for unread counts, `(userId, savedAt)`; GIN full-text on `SourceMessage.text` + `Announcement.title/summary` when search (4.5) arrives.

## 6. Processing pipeline

```mermaid
flowchart LR
  C["Connector<br/>(Telegram, email, feed...)"] -->|normalized message| I["Ingest service<br/>store SourceMessage<br/>(idempotent)"]
  I --> D["Duplicate check<br/>(hash, then fuzzy)"]
  D --> E["Extract<br/>rules first, AI later"]
  E --> M["Match to profile<br/>(courses, program, year)"]
  M --> A["Announcement<br/>+ reasons"]
  A --> S["Suggestions<br/>(AIAction, PROPOSED)"]
  S -->|student approves| X["Normal services<br/>(tasks, assignments, library)"]
```

- **Connectors** only fetch and normalize. They never classify, never write to Academic Hub tables.
- **Extraction** has two layers behind one interface: a rules extractor (course-code regex like `[A-Z]{2,4}\s?\d{3,4}`, dates, keywords like "exam", "deadline") that works with no AI at all, and an AI extractor added once `AIService` exists. The AI must return a quote for every *stated* field; a field without a matching quote in the original text is downgraded to *inferred*. It is never allowed to fill in a course code, date or audience that isn't there.
- **Matching** is plain code, not AI, so reasons are exact: "Mentions CS401, which is one of your courses", "Addressed to 4th-year Computer Science; your profile says Computer Science, year 4", "Addressed to 3rd-year Accounting; doesn't match your profile → Not for me (you can change this)". If no rule is confident, the result is *Needs review*.
- **Privacy:** only the student's own messages and own profile are ever sent to the AI provider for their own processing.

## 7. Interface (consistent with the existing shell)

- New sidebar section **Inbox** (`/inbox`), `planned` until increment I1 ships.
- Tabs/filters, kept short: **For me** (default), **Needs review**, **All**, **Saved**. Filters: course, category (deadlines, exams, materials, general...), source, unread. "By institution" is a filter, not a tab, since most students have one.
- Each item: title, one-line summary, source icon + name, date, matched course chips, "Why am I seeing this?" (the reasons), attachment chips, and suggested actions ("Add to tasks", "Add exam to calendar") as buttons that open a confirm dialog. The original message is one click away and always shown in full.
- Corrections: "Not for me" / "This is for me", change course, edit a field. Corrections are saved as `USER` provenance.
- **Settings → Connected sources**: each connector card shows its real status, last successful sync, permissions it uses (in plain words), included channels/courses, "Sync now" where supported, and "Disconnect". Connectors not built yet are listed as "Coming later" with no button.
- Dashboard: one small "Inbox: 3 new for you, 1 needs review" card with a link, nothing more.

## 8. Implementation increments (proposed order)

Order adjusted from the brief because of what the research found: forwarding (Telegram and email) works for every student without anyone's approval, while automatic collection needs channel admins, and Gmail OAuth needs a paid security assessment to launch.

| # | Increment | Depends on | Delivers (all real, nothing faked) |
|---|---|---|---|
| I0 | **Prerequisites**: Institution/Program/AcademicYear with faculty, department and year of study (done in Phase 2); Inbox reads them only through `getAcademicProfile(userId)` | 2.1, 2.2 | Profile data to match against |
| I1 | **Inbox data model + UI + "Paste an announcement"** (MANUAL source) + rules extractor + matching + reasons + Needs review + read/save | I0 (works with courses only if I0 isn't finished) | A usable inbox from day one: the student pastes text from anywhere |
| I2 | **Ingestion foundation**: `Job` table + worker (ADR-021), idempotent ingest, duplicate detection, retries | I1 | Connectors can plug in safely |
| I3 | **Telegram forward-to-bot**: bot, account linking with one-time code, webhook (polling in dev), original links, attachments ≤ 20 MB stored (pulls 3.5 storage forward) | I2; reem creates the bot with @BotFather | First real connector |
| I4 | **Suggestions**: `AIAction` table + approval UI (pulls 5.5 forward, rules-based suggestions first), deadline-change diffs; save attachments to Library (pulls minimal 3.4 forward) | I3 | Announcements turn into tasks/calendar items after confirmation |
| I5 | **AI extraction and summaries** (pulls 5.1 `AIService` forward) with stated/inferred + quotes, duplicate/conflict hints | I4; LLM provider key | Better classification, summaries on request |
| I6 | **Email forwarding address** + **Moodle calendar URL** + **web feeds (RSS/iCal)** | I2; inbound email provider | Email and Moodle deadlines without OAuth |
| I7 | **Telegram automatic collection** where an admin adds the bot (channels; groups in privacy mode), membership check with `getChatMember` | I3; deployed HTTPS | Hands-free for cooperating channels |
| I8 | **Outlook (Graph `Mail.Read`) and Gmail (`gmail.readonly`, testing mode first)** OAuth, folder/label selection, incremental sync | I2, ADR-023; Gmail launch needs CASA | Direct mailbox sync where allowed |
| I9 | **Google Classroom** (read-only scopes) and **Moodle web services** (per site, non-SSO) | I8 OAuth groundwork | LMS announcements |
| I10 | **University-specific adapters** on request, advanced intelligence | I6 | — |

Each increment follows the project rules: plan → code → tests (including a cross-user authorization test for every new service) → lint + typecheck + tests → docs → PR into `develop`.

### How it will be tested
- **Unit:** rules extractor (course codes, dates in several formats, "stated" requires a quote), matcher (the CS-year-4 vs Accounting-year-3 example from the brief), duplicate hashing, Telegram update parsing from recorded sample payloads, webhook secret check.
- **Integration (real Postgres):** ingest is idempotent (same message twice → one row), cross-user isolation (user B can't read, correct or approve user A's announcements, attachments or suggestions), approving a suggestion creates the task through the normal service, a deadline change keeps the old value.
- **E2E + axe:** paste an announcement → it appears under For me with a reason → confirm "Add to tasks" → task exists. Inbox and Settings pages added to `e2e/accessibility.spec.ts`.
- External APIs are never called in tests; connectors are tested against recorded, anonymized payloads.

## 9. Things the owner will need to decide or do later (not now)
- Create the Telegram bot in @BotFather (I3) and keep its token as a secret.
- Choose an inbound email provider (I6) and an LLM provider (I5). Each will be an ADR with options and costs.
- Hosting with a public HTTPS URL before automatic Telegram or OAuth go live (I7/I8).
- Whether to pay for Gmail's security assessment before a public launch, or rely on forwarding (I8).
- A privacy policy section on connected sources (Phase 6.5 moves earlier if Inbox launches first).

## 10. Open questions for the owner
1. Is the proposed order OK (paste → Telegram forwarding → suggestions → AI → email forwarding/Moodle calendar → automatic Telegram → OAuth email → Classroom/Moodle API)?
2. Should Inbox go before Phase 3 (Learning Hub), as proposed, with small Phase 3/5 foundations pulled forward?
3. Which platforms does your own university actually use? Starting with the ones you use lets us test with real data.

## 11. What I1 actually built (2026-12-11)

- **Tables** (`*_academic_inbox` migration): `SourceMessage` (kind `MANUAL` only so far), `Announcement`, `AnnouncementFact` (named `AnnouncementField` in §5; facts `COURSE_CODE`, `AUDIENCE`, `YEAR_OF_STUDY`, `DATE`, `CATEGORY`), `AnnouncementCourse`. `SourceConnection`, `ConnectedSource`, `AnnouncementAttachment`, `TelegramLink` and `Job` come with the increments that need them. Category corrections are stored on `Announcement.categorySetBy`, relevance corrections on `relevanceSetBy`; extracted facts are not editable yet.
- **Rules extractor** `src/lib/inbox/extract.ts` (`rules@1`): course codes (`CS401`, `MATH 2010`, `ACC-301A`), audience ("3rd year Accounting students", "all students"), year of study, dates. A date without a year is stored as `--12-15`, never with a guessed year; `03/04/2026` is kept as written because day/month order differs by country. Category is a keyword guess, stored as `INFERRED` with the keyword.
- **Matcher** `src/lib/inbox/match.ts`: compares facts with `getAcademicProfile` (active programs, year of study, active courses). Course code or clear course-title mention → For me; audience/year mismatch → Not for you; conflicting or missing signals → Needs review. Every decision lists its reasons. Matching runs when the announcement is added and again for all announcements whenever the student saves or deletes a course, term, institution, program or academic year (Phase 2C O4, ADR-032, `recalculateRelevance` in `src/modules/inbox/service.ts`); every move is logged and explained.
- **Duplicates:** the same text (ignoring case and spacing) pasted twice by the same student is refused. Fuzzy duplicates across sources come with I2.
- **Not in I1:** attachments, AI, summaries, suggestions to create tasks, connectors.

## 12. What I2/I3 actually built (2026-12-11)

- **One ingest path** (`ingestMessage` in `src/modules/inbox/service.ts`): paste and Telegram both use it. A message with a source ID (`SourceMessage.externalId`, unique per user and source kind) is stored once. The same text arriving from a second source is attached to the existing announcement instead of creating a copy; pasting the same text twice is still refused.
- **Telegram forward-to-bot** (`src/modules/telegram/`): one-time link codes (15 minutes, only the hash stored), `TelegramLink` (one Telegram account ↔ one CoursePilot user), webhook route `/api/telegram/webhook` with constant-time secret check, replies sent in the webhook response. Group chats are ignored. Setup and diagrams: `TELEGRAM_SETUP.md`.
- **Files** from Telegram are listed by name, type and size and the course code in a file name counts for matching ("CS401_Lecture3.pdf"), but files are not downloaded until file storage exists (Phase 3.5 pulled forward with I4).
- **Change from the plan:** the `Job` table and worker (ADR-021) are not built yet. Telegram messages are small and handled within the webhook request, and Telegram itself retries when CoursePilot answers with an error. A job queue would have had nothing to do, so it waits for the first real background work: file downloads (I4) or scheduled Moodle calendar syncs (I6). See ADR-024.

## 13. What I4 actually built so far (2026-12-11)

- **Suggested actions** (`src/lib/inbox/suggest.ts`, `src/modules/inbox/suggestions.ts`): when an announcement is added, rules look at its category and stated dates. An exam announcement suggests an exam, an assignment or deadline suggests an assignment, an event suggests a to-do. Only full dates (day, month and year) that are today or later are used, at most three per announcement.
- **Nothing is invented:** the time is filled in only when the text states exactly one time, and the course only when exactly one of the student's courses is linked. Otherwise the field is empty and the student must fill it in; the form shows the exact words each value came from.
- **Nothing happens without the student:** the announcement page shows a "Suggested actions" card. The student can change every field, then press Add (creates the record through the normal services) or Dismiss. The inbox list shows "1 suggestion" on items with open suggestions.
- **Stored in** `SuggestedAction` (ADR-025), which also records what was created, so AI suggestions in I5 can use the same table.
- **Not yet:** deadline-change detection ("the deadline moved from Friday to Monday") needs AI extraction (I5); saving attachments to a Library needs file storage.

## 14. What I6 built so far: Moodle calendar (2026-12-11)

- **For the student:** Settings → Connected sources → Moodle calendar. The card explains where to find the link in Moodle (Calendar → Export calendar → All courses, Recent and next 60 days → Get calendar URL). Paste it once; each upcoming assignment or quiz becomes an inbox item, matched to courses through the course code Moodle puts in the event, with a suggested assignment or exam already holding the date and time.
- **Code:** `src/lib/ical.ts` (iCalendar reader), `src/modules/feeds/` (`fetch.ts` safe download, `service.ts` add/check/remove/sync, `feed-card.tsx`), `src/server/secrets.ts` (encryption). Any iCal link works, not only Moodle.
- **Safety:** link stored encrypted and never shown back; https only; private network addresses refused; 15 s and 2 MB limits (ADR-026).
- **Freshness:** checked when added, on "Check now", and when the Inbox is opened if over 6 hours old. A moved deadline arrives as a new item; the old one stays (spotting changes is I5).
- **Not yet:** email forwarding, RSS, and syncing while nobody has the app open (needs the job runner).

## 15. What I9 built so far: Google Classroom (2026-12-11)

- **For the student:** go to Settings → Connected sources → Google Classroom → Connect, then approve read-only access at Google. Your active courses are listed. For each one, choose whether to include it and which CoursePilot course it belongs to (CoursePilot guesses this when the course code matches). Announcements from the last 30 days and upcoming coursework go into the Inbox, marked "Posted in your Google Classroom course …". Coursework with a due date comes with a suggested assignment.
- **Code:** `src/modules/classroom/` (`google.ts` is the only file that talks to Google; `service.ts` connects, syncs and disconnects; `classroom-card.tsx`), routes `src/app/api/google/{connect,callback}`.
- **Owner setup:** a Google Cloud OAuth client, see `GOOGLE_CLASSROOM_SETUP.md`. Schools may block outside apps; CoursePilot says so plainly and never works around it.
- **Not yet:** Classroom "material" posts (only announcements and coursework are read), and syncing while nobody has the app open.
