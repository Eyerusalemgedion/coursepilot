# Architecture Decision Records — CoursePilot

Each decision is short: context, the choice, alternatives, and why. New decisions are appended; old ones are marked "Superseded" rather than deleted.

---

## ADR-001 Modular monolith on Next.js App Router
- **Date:** 2026-12-10 · **Status:** Accepted
- **Context:** One developer, early product, needs to ship and learn quickly.
- **Decision:** A single Next.js 16 app containing UI, server actions and services, organized into feature modules under `src/modules/`.
- **Alternatives:** Separate frontend + Express/Nest API; microservices.
- **Why:** One codebase, one deploy, one language. Server Components and Server Actions remove most of the need for a separate API. Module boundaries keep it splittable later.

## ADR-002 PostgreSQL + Prisma
- **Date:** 2026-12-10 · **Status:** Accepted
- **Context:** Data is highly relational (courses, topics, activities, many-to-many links) and needs full-text search.
- **Decision:** PostgreSQL with Prisma ORM (v7, using the `pg` driver adapter).
- **Alternatives:** MongoDB (weak for many-to-many), Drizzle ORM (good, but Prisma's schema file and migrations are easier to learn from), Supabase client directly (ties data access to one vendor).
- **Why:** Relational integrity, cascades for account deletion, built-in full-text search and a path to `pgvector` for AI retrieval. Prisma gives typed queries and readable migrations.

## ADR-003 Better Auth for authentication
- **Date:** 2026-12-10 · **Status:** Accepted (chosen by the product owner)
- **Context:** Need secure email/password login now, social login maybe later, and users must own their data.
- **Decision:** Better Auth, running inside the app, storing users/sessions/accounts in our Postgres via its Prisma adapter.
- **Alternatives:** Clerk (hosted, fast, but users live in a third-party system and it needs paid tiers at scale); Supabase Auth (hosted, bundles DB+storage, but ties us to one vendor); Auth.js (long-running v5 beta); writing our own (risky).
- **Why:** No external account or keys needed to develop and test, data stays in our database, works with Next 16 and Prisma, has rate limiting and can add OAuth/2FA later.

## ADR-004 Server Actions as the main write API
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** Forms call Server Actions; Route Handlers only for auth, uploads/downloads, export, webhooks.
- **Why:** Less boilerplate, type-safe end to end, works with progressive enhancement. Each action still authenticates and validates as if it were a public endpoint (because it is one).

## ADR-005 Zod for validation
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** Zod schemas per module, used by server actions and to show form errors.
- **Alternatives:** Valibot, Yup.
- **Why:** Most widely used with TypeScript and Next.js; recommended in Next's own docs.

## ADR-006 Vitest + Playwright for testing
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** Vitest for unit and integration tests (integration against a real Postgres test DB), Playwright for E2E.
- **Why:** Vitest is fast and TypeScript-native; testing services against real Postgres catches ownership and constraint bugs that mocks hide.

## ADR-007 `userId` on every private table
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** Denormalize the owner onto every private row, even nested ones.
- **Alternatives:** Derive ownership through parent joins.
- **Why:** One simple, index-backed filter for every query; much harder to forget an ownership check. Cost: services must keep child `userId` equal to parent `userId` (enforced in services and tested).

## ADR-008 AI as proposals, not direct writes
- **Date:** 2026-12-10 · **Status:** Accepted; the separate `AIAction` table is superseded by ADR-044 (proposals are `SuggestedAction` rows)
- **Decision:** AI writes `AIAction` proposals; an executor applies approved ones through normal services. AI-created content carries `origin = AI`.
- **Why:** Meets the product rules that AI suggestions are distinguishable, consequential changes need approval, and AI never fabricates records.

## ADR-009 Provider-independent AI service layer
- **Date:** 2026-12-10 · **Status:** Accepted (design)
- **Decision:** An internal `AIService` interface with one adapter per LLM vendor; provider and model chosen by env vars.
- **Why:** Avoid lock-in, allow cheaper models for simple tasks, keep vendor SDK types out of feature code.

## ADR-011 Theme via CSS variables and `data-theme`
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** Colours are CSS variables (design tokens). The saved theme preference sets `data-theme` on the app shell; without it the OS setting applies.
- **Alternatives:** Tailwind `dark:` classes on every element; a client-side theme library.
- **Why:** Components use one set of class names, dark mode costs no extra markup, and the server can render the right theme with no flash.

## ADR-010 Local Postgres via Docker Compose
- **Date:** 2026-12-10 · **Status:** Accepted
- **Decision:** `docker-compose.yml` provides Postgres for development and tests; production uses a managed Postgres chosen at deployment (Phase 6).
- **Why:** Free, offline, identical for every developer; production choice can wait.

## ADR-012 shadcn/ui + Lucide for UI components, shadcn token names
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** Use [shadcn/ui](https://ui.shadcn.com) (style `base-nova`, built on Base UI) for interactive components and [Lucide](https://lucide.dev) (`lucide-react`) for icons. Design tokens in `globals.css` are renamed to shadcn's convention (`primary`, `muted-foreground`, `accent`, `card`, `destructive`, ...); CoursePilot extras (`surface`, `danger-soft`, `success`) stay. Tailwind's `dark:` variant is redefined to follow `data-theme` as well as the OS setting.
- **Alternatives:** Keep hand-written components only; a packaged library such as MUI or Chakra.
- **Why:** shadcn copies component source into `src/components/ui`, so we own and can read every line (good for learning) and there is no runtime library to fight. Its components are built on an accessible primitives layer (keyboard, focus, ARIA). Using its token names means `npx shadcn add <component>` output matches our palette with no edits. Lucide is shadcn's default icon set, tree-shakes to only the icons used, and marks icons `aria-hidden` by default.
- **Note:** `components.json` was written by hand because the shadcn registry host is blocked in the cloud dev container; it was validated against the CLI's own schema. On a normal machine `npx shadcn add button` works as usual. The old `components/ui/button.ts` was renamed to `button-styles.ts` so it doesn't clash with shadcn's `button.tsx`.

## ADR-013 Academic Hub starts with Term → Course → Assignment
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** Phase 2 begins with the three entities a student uses every week: terms (semesters), courses and assignments. A Term belongs directly to the user; Institution → Program → AcademicYear will be added later as an *optional* parent, so nothing built now has to be redone. A Course's `termId` is optional.
- **Alternatives:** Build the full Institution → Program → AcademicYear → Term chain first.
- **Why:** The full chain makes a new user fill in four forms before they can add one course. Starting from terms gives a useful product sooner, and optional parents can be added with a new migration without breaking existing rows.
- **Dates and time zones:** term start/end are calendar dates (`DATE` column, no time), so "1 September" never shifts to 31 August for someone west of UTC. Assignment due times are real instants stored in UTC; the form takes the user's local time and converts it with their profile time zone (`src/lib/dates.ts`, tested including daylight-saving cases).
- **Ownership:** every row has `userId` (ADR-007). Services use `updateMany`/`deleteMany` with `{ id, userId }`, so another user's ID matches nothing, and they check a linked parent (a course's term, an assignment's course) belongs to the same user before saving. Another user's course renders the same "Page not found" as a course that doesn't exist.

## ADR-014 Exams as Assessments with one user-entered Result; "grade so far" is computed, never stored
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** Exams, quizzes and graded projects are `Assessment` rows. The mark is a separate `AssessmentResult` (at most one per assessment) with `origin`, which the service always sets to `USER`. A course's "grade so far" is calculated on each page view by `courseGradeSummary` (`src/lib/grades.ts`) and not saved.
- **Alternatives:** Put score columns on Assessment; store a course grade column.
- **Why:** A separate result table keeps "planned" and "marked" clearly apart (an exam without a result is upcoming) and leaves room for AI-proposed results to be blocked by `origin`. A stored grade could go stale when a result changes; computing it is cheap and always matches the data.
- **How the grade is calculated:** only results with a numeric score and "out of" count; letter-only grades are not converted. If every counted result has a weight, it is a weighted average (and the page shows how much of the course it covers); otherwise it is a plain average and the page says so. Assignment marks are not part of it yet, because assignments don't have a score field.

## ADR-015 Calendar is a read-only view; month grid plus agenda list
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** There is no calendar table. `getCalendarItems` reads dated assignments, assessments, tasks and term start/end dates for a range and merges them, grouping by calendar day in the user's time zone. Wide screens get a month grid (a real `<table>` with weekday headers); phones get an agenda list of days with items, because a 7-column grid is unreadable at 320-400px.
- **Alternatives:** A separate `CalendarEvent` table copied from the other records; a calendar library.
- **Why:** One source of truth: editing an assignment's due date moves it on the calendar with no syncing. A table plus icons with hidden text labels keeps the view usable with a screen reader and doesn't rely on colour. No library is needed for a month grid, and the grid maths is small and unit-tested (`src/lib/calendar.ts`).
- **Related fix:** React resets a form after a server action, and a `<select>` returns to its first-render value even when we echo a different one. Forms now use `key={formKey(state)}` so they remount with the echoed values after an error.

## ADR-016 Institution → Program → AcademicYear as optional parents; an academic profile for relevance
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** Add Institution, Program and AcademicYear as ADR-013 planned. A Term may point to an AcademicYear (optional, SET NULL on delete), so nothing built earlier changes. Program stores free-text `faculty` and `department` plus `yearOfStudy` (the student's current year). `getAcademicProfile(userId)` returns the student's active programs and active courses.
- **Alternatives:** Put faculty/department/year on the Profile; pick from a shared directory of universities.
- **Why:** A student can be in more than one program (e.g. a double degree), so these belong to the program, not the profile. A shared directory needs curation and admin tools that don't exist yet; free text works today and `Institution.verified` (always false for now) leaves room for one. The planned Academic Inbox needs institution, department and year of study to judge which announcements are relevant; `getAcademicProfile` is the one place it should read them from. It returns only what the student typed and never fills gaps.
- **Security note:** "Add program" and "Add academic year" pages take a parent id from the URL only to pre-select it, and only if the user owns it; the save action checks ownership again.

## ADR-017 Course progress means recorded work, never a time-based estimate
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** The dashboard's "Course progress" shows, per active course, how many of its assignments are submitted and the "grade so far" from ADR-014. It does not show "% of term elapsed" or any predicted grade.
- **Why:** The product promise is that progress is based on recorded evidence. Time elapsed says nothing about learning, and a predicted grade would be a guess shown as fact. A course with no assignments says "No assignments added" rather than 0% or 100%.
- **Week view:** `/tasks/calendar?view=week&week=YYYY-MM-DD` reuses the month grid with a single row (any day in the week is accepted and normalised to its Monday; helpers in `src/lib/calendar.ts`, unit-tested).

## ADR-018 In-app reminders as rows checked on page load; no email or push yet
- **Date:** 2026-12-11 · **Status:** Accepted
- **Decision:** A `Reminder` row points at exactly one assignment, exam or task (a database CHECK constraint enforces "exactly one"). Its time is either relative to the item's date (1 hour / 1 day / 3 days / 1 week before) or a time the user chooses. Every signed-in page counts due, undismissed reminders and shows a banner; `/reminders` lists them with Dismiss and Snooze.
- **Alternatives:** A `remindAt` column on each table (as first sketched for Task); a background job that sends email or web push.
- **Why:** One table lets an item have several reminders and keeps the reminders page a single query. Sending email or push needs a job runner, an email provider and notification consent, none of which exist yet (the same gap that blocks password reset, 1.12). The UI says plainly that reminders only appear inside the app.
- **Known limit:** a relative reminder is calculated when it is set. If the item's date changes later, the reminder keeps its old time; the user can remove it and set a new one. Recalculating on date change is a candidate for later.

## ADR-020 Academic Inbox data is per-user, originals are immutable
- **Date:** 2026-12-11 · **Status:** Accepted (owner approved the plan 2026-12-11; implemented in I1)
- **Context:** Several students may receive the same channel post. Storing it once and sharing it would save space and AI cost, but it would be the first table without a single owner.
- **Decision:** Every Inbox row (`SourceConnection`, `ConnectedSource`, `SourceMessage`, `Announcement`, ...) has a `userId`, like the rest of the app (ADR-007). The received message (`SourceMessage`) is stored as-is and never edited; interpretations live in separate rows with provenance `STATED` / `INFERRED` / `USER`.
- **Alternatives:** Shared `SourceMessage` per public channel with per-user `Announcement` rows.
- **Why:** Keeps the one simple ownership rule and makes account deletion and export trivial. Sharing can be added later with its own ADR if cost requires it. Keeping the original untouched lets the student always compare the AI's reading with what was actually said.

## ADR-021 Background jobs: one Postgres `Job` table and a worker process
- **Date:** 2026-12-11 · **Status:** Proposed (decision moved forward from Phase 3 because Inbox needs it)
- **Decision:** A single `Job` table (type, payload, status, attempts, `runAfter`, `lockedAt`, `lastError`) used by Inbox sync/ingest/download and later by Library processing (replacing the planned `ResourceProcessingJob`). A small Node worker claims jobs with `SELECT ... FOR UPDATE SKIP LOCKED`, retries with backoff, and respects provider rate limits by scheduling `runAfter`.
- **Alternatives:** A hosted queue (Inngest, QStash), Redis + BullMQ, or doing work inside the request.
- **Why:** No new infrastructure for development and tests, jobs are visible with a SQL query, and failures are stored instead of lost. If hosting is serverless, the same table can be driven by a scheduled function instead of a long-running worker; that choice is made at deployment (6.7).

## ADR-022 Connectors only fetch; extraction, matching and suggestions are separate layers
- **Date:** 2026-12-11 · **Status:** Accepted (extractor and matcher are separate pure modules in `src/lib/inbox`, I1)
- **Decision:** Each source is a connector module (`src/modules/inbox/connectors/<kind>`) with one job: turn provider data into a normalized message and hand it to the ingest service. Extraction (rules first, AI behind `AIService` later), relevance matching (plain code against `getAcademicProfile`) and suggestions (`AIAction` proposals, ADR-008) are separate services. Connectors never write to Academic Hub tables.
- **Why:** Adding a source doesn't touch business rules, AI can be swapped or turned off without breaking ingestion, and relevance reasons stay exact because they are computed, not generated.

## ADR-023 External credentials encrypted at rest, minimum scopes
- **Date:** 2026-12-11 · **Status:** Accepted (first used for Moodle calendar links, ADR-026)
- **Decision:** OAuth refresh tokens and other per-user credentials are encrypted with AES-256-GCM using a key from a validated env var (`INTEGRATIONS_ENCRYPTION_KEY`) before they are saved; only the server decrypts them. Each connector requests the narrowest read-only scope (Graph delegated `Mail.Read`, `gmail.readonly`, Classroom `*.readonly`). Disconnecting deletes the credentials and revokes the token where the provider supports it. A Moodle password, if ever used, is exchanged for a token and never stored.
- **Alternatives:** Store tokens in plain columns (as Better Auth's `Account` table does by default); a cloud secrets manager per user.
- **Why:** A database leak should not hand out access to students' mailboxes. A single app-level key is simple enough for one developer and can move to a managed key service at deployment.

## ADR-024 Telegram bot: webhook replies in the response, polling only for local development, no job queue yet
- **Date:** 2026-12-11 · **Status:** Accepted
- **Context:** The bot must work in production (Telegram calls an HTTPS webhook) and on a laptop (no public URL). ADR-021 planned a job queue for ingestion.
- **Decision:** The webhook handles each update inside the request and returns the bot's answer as a `sendMessage` call in the response body, which Telegram executes. For local development, `scripts/telegram-dev-poll.mjs` uses `getUpdates` and forwards each update to the same local route, so there is one code path. Requests must carry the `X-Telegram-Bot-Api-Secret-Token` set with `setWebhook`; it is compared in constant time. On an internal error the route answers 500 so Telegram retries. The `Job` table from ADR-021 is deferred until file downloads or scheduled syncs need it.
- **Alternatives:** Calling `sendMessage` from the server (needs outbound access and error handling for a second request); queueing every update as a job (more moving parts with nothing slow to do yet).
- **Why:** Fewer moving parts, the server never needs to call Telegram, tests can exercise the whole bot through the route with sample updates, and nothing is built before it has a job to do.

## ADR-025 Suggested actions get their own `SuggestedAction` table, used by rules now and AI later
- **Date:** 2026-12-11 · **Status:** Accepted
- **Context:** The Academic Inbox should offer "add this deadline" from an announcement, but never create anything on its own (ADR-008: AI proposes, the user approves). The planned `AIAction` table (Phase 5) does not exist yet, and the first proposals come from rules, not AI.
- **Decision:** A `SuggestedAction` table stores each proposal: `kind` (`ADD_ASSIGNMENT`, `ADD_EXAM`, `ADD_TASK`), a JSON `payload` with the evidence for each value, `proposedBy` (`rules@1` now, a model name later), `status` (`PROPOSED`/`ACCEPTED`/`DISMISSED`) and, once accepted, `resultType` + `resultId` of the record it created. Accepting goes through the normal assignment, exam and task services with the student's edited values, so the same validation and ownership checks apply. A date is only proposed when the announcement states a full date; a time or course is only filled in when the text leaves no doubt, otherwise the student must fill it in.
- **Alternatives:** Build `AIAction` now (it carries conversation and risk fields the inbox doesn't need); create records directly and let the student delete wrong ones (breaks ADR-008 and the "never invent details" rule).
- **Why:** A small table that does one job, an audit trail of what was proposed and what the student did with it, and AI extraction (I5) can write to the same table with a different `proposedBy`.

## ADR-026 Moodle calendar links: read on add, on "Check now", and when the Inbox is opened
- **Date:** 2026-12-11 · **Status:** Accepted
- **Context:** Moodle's calendar export link is the simplest official way to get a student's deadlines (no password, no admin approval). The link contains a personal key, and the server has to download a URL that a user typed. There is no background job runner yet (ADR-021, ADR-024).
- **Decision:** A `CalendarFeed` row stores the link encrypted with AES-256-GCM (ADR-023) and a keyed hash to spot duplicates; Settings shows only the site name. The key is `INTEGRATIONS_ENCRYPTION_KEY`, or derived from `BETTER_AUTH_SECRET` with HKDF when that is not set, so local setup needs nothing new. The link is downloaded when it is added (a wrong link is refused at once and nothing is saved), when the student presses "Check now", and after the Inbox page is sent if the last check is over 6 hours old (Next's `after()`, so the page never waits on Moodle). Downloads must use https, may not resolve to private, loopback or link-local addresses (checked again on each redirect, at most 3), time out after 15 s and stop at 2 MB. Each upcoming event (today to one year ahead) goes through `ingestMessage` with an ID made of the event's UID and start time, so repeats are skipped and a moved deadline arrives as a new item.
- **Alternatives:** A cron job or worker now (nothing else needs it yet, and it must run somewhere outside the web server); asking for the Moodle password and using the web service API (riskier, often blocked by SSO, planned for I9); storing the link in plain text (a database leak would expose every student's Moodle calendar).
- **Why:** Works with no extra setup, is safe to run on a server, and keeps deadlines fresh for anyone who uses the app. Known limits: the address check happens just before connecting, so a DNS answer that changes a moment later could slip past (a hosted version should send these downloads through an egress proxy); calendars are only re-read when someone opens the Inbox.

## ADR-027 Google Classroom: own read-only OAuth flow, separate from sign-in
- **Date:** 2026-12-11 · **Status:** Accepted
- **Context:** reem's university uses Google Classroom. Classroom's API needs OAuth consent from each student. The Classroom scopes are "sensitive", so an unverified app shows a warning and is limited to 100 users. Apps in Testing mode lose access after 7 days. Schools can block outside apps from school accounts.
- **Decision:** CoursePilot runs its own OAuth flow (`/api/google/connect` and `/api/google/callback`). It does not add Google as a sign-in method in Better Auth. It asks only for read-only scopes (`classroom.courses.readonly`, `classroom.announcements.readonly`, `classroom.coursework.me.readonly`, plus `openid email`) and uses PKCE. A one-time `state` is tied to the signed-in user, expires after 10 minutes, and only its hash is stored. The refresh token is encrypted (ADR-023); access tokens are never stored. If the student unticks a permission, the grant is revoked and they are told why. Each Classroom course can be included or left out and linked to a CoursePilot course; a link is guessed only when exactly one course code or title matches. Items from the student's own Classroom courses are marked relevant with the reason "Posted in your Google Classroom course …" (`sourceRelevance` in `ingestMessage`). Only announcements from the last 30 days and upcoming (or recent undated) coursework are imported, so connecting doesn't flood the inbox. Syncing happens on connect, on "Check now", and via `after()` when the Inbox is opened if the last check is over 3 hours old (as in ADR-026).
- **Alternatives:** Better Auth's Google provider with extra scopes (it would also turn Google into a way to sign in, and Better Auth keeps tokens in plain columns by default); scraping Classroom pages (against Google's terms, and breaks when the site changes); Gmail notifications from Classroom (indirect, and needs the restricted Gmail scope).
- **Why:** Least access needed, sign-in stays separate from data access, and the setup is honest about the limits Google and schools impose. Setup steps: `GOOGLE_CLASSROOM_SETUP.md`. Tests use a fake Google (`e2e/fake-google.mjs`, `GOOGLE_API_BASE_FOR_TESTS`).

## ADR-028 Academic setup is optional, computed from real data, and works without AI
- **Date:** 2026-12-11 · **Status:** Accepted (owner decisions 1 and 5, `ONBOARDING_AND_ACADEMIC_RECORDS.md` §7)
- **Decision:** No onboarding wall: sign-up lands on the dashboard. A dismissible "Set up your studies" card and a 4-step `/setup` page (institution, program, current term, courses) save each step as it is completed; every step can be skipped. The card's checklist is computed from the student's rows; `Profile.onboardedAt` only records that the card was hidden. Course entry from pasted text goes through a review table of *draft rows* (value + source text); rules (`parseCourseList`) produce drafts now, an AI source can produce the same shape later. Saving always uses the normal services.
- **Alternatives:** A required onboarding wizard; stored "step done" flags; building setup around an AI chat.
- **Why:** Students reach the app immediately; a computed checklist can't claim something is done when it isn't; AI is never on the path of sign-up or basic profile editing, so registration keeps working with AI off, failing or not yet built.
- **As built (O5):** `/setup` reuses the Studies, Terms and Courses forms with a `returnTo` field; their actions redirect there only if it is a `/setup?step=…` URL (`safeSetupReturn`), so the field can't send a student elsewhere. The checklist (`src/lib/setup.ts`, `getSetupStatus`) counts institutions, active programs, a term whose dates cover today, and active courses. The card also disappears by itself once all four are done. The draft-rows review table arrives with O7.
- **As built (O7):** `courseListAction` has two steps in one form: "read" parses and returns draft rows (nothing saved); "save" rebuilds the rows from the submitted form (never from earlier state), validates each with `CourseSchema`, and calls `createCourses`, one transaction for all rows. An AI source (O10) only has to return the same `DraftCourse[]`.

## ADR-029 Course history is an append-only `CourseChange` log; dropping is not deleting
- **Date:** 2026-12-11 · **Status:** Accepted (owner decision 4)
- **Decision:** Adding, dropping, re-adding, completing and editing (code, title, term, credits) a course writes a `CourseChange` row with the date it happened at university (`effectiveOn`) and what changed. Drop sets status `DROPPED`, dismisses the course's pending reminders and hides its open items from upcoming lists; it never deletes assignments, exams, results, notes, learning activities or Inbox links. Delete is permanent, sits in a separate "Danger zone", lists what will be removed and requires typing the course name. Future journal entries and notes linked to a deleted course are kept and unlinked (SET NULL).
- **Alternatives:** `addedOn`/`droppedOn` columns on `Course` (loses re-adds and code changes); soft delete (hides records the student wants to keep seeing).
- **Why:** The requirement is a history. A log answers "when" and "what changed", and code changes matter for Inbox matching.

## ADR-030 A curated, growable institution directory; a student's institution stays their own row
- **Date:** 2026-12-11 · **Status:** Accepted (owner decision 3)
- **Decision:** `InstitutionDirectoryEntry` is a shared, read-only table of public facts (name, short name, aliases, country, website, source), keyed by a stable `slug` and upserted from a reviewed data file by a seed script. Picking an entry creates the student's own `Institution` row with `directoryId`; typing a new name still works. `verified` stays false; the UI says "From directory" or "Added by you". Retired entries get `active = false`, never deleted. Third-party datasets are only imported after their license is verified (the Hipo `university-domains-list` had no license file on 2026-12-11).
- **Why:** Search needs a shared list, but nothing a student types may become visible to others or look official. A data file + seed lets the list grow by small PRs without migrations.
- **As built (O6):** The seed is `scripts/seed-directory.ts`, run with plain Node (type stripping) and `pg`, so it needs no extra TypeScript runner; `tsconfig` allows `.ts` import extensions for it. CI runs it before the E2E tests. The starter list is 10 Ethiopian public universities with names and common short names only; `website` stays empty until someone opens and checks the site (a data-file test enforces "website checked" in `source`). Search is a plain GET form (works without JavaScript); matching ignores case, accents and punctuation, and ranks an exact short name first. The directory is filtered in memory because it is short; move it to SQL if it grows past a few hundred entries.

## ADR-031 Fees are a personal ledger with derived balances and no payment gateway
- **Date:** 2026-12-11 · **Status:** Accepted (owner decision 2)
- **Decision:** `FeeItem` (what is owed: kind, amount, ISO currency, optional term/year and due date) and `FeePayment` (`PAYMENT`/`DISCOUNT`/`REFUND`, amount > 0, date, method, reference). Balance and status (Paid, Partly paid, Unpaid, Overdue, In credit) are computed on read, never stored. One currency per fee, no conversion; totals per currency. Due dates show on the calendar and deadlines and can have reminders (`Reminder.feeItemId`). CoursePilot never moves money, never claims a payment is verified, and leaves fee data out of AI context unless the student asks about fees.
- **Why:** Same reasoning as "grade so far" (ADR-014): a derived number can't drift from its records. A gateway would bring payment regulation and liability that a personal record doesn't need.
- **As built (O8a):** Sums are done in integer cents (`toCents`), never floating point. The database enforces amount > 0, a 3-letter upper-case currency, and "exactly one target" on reminders (now four targets). Fee reminders count back from 09:00 on the due date in the student's time zone, because a fee has a date but no time. Removing a payment is allowed (a typo should be fixable); the balance is simply recalculated.

## ADR-032 The Inbox recalculates relevance automatically when the academic profile changes, and explains each change
- **Date:** 2026-12-11 · **Status:** Accepted (owner decision 6)
- **Decision:** Any change to the student's institutions, programs, academic years, terms or courses triggers re-matching of all their announcements, after the save returns (`after()`), in batches. Only system decisions change (`relevanceSetBy = SYSTEM`, course links with `setBy = SYSTEM`); originals, read/saved states and the student's own corrections are kept. Each change is logged in `AnnouncementRelevanceChange` (from, to, trigger, reasons) and shown on the announcement. Matching gains institution, faculty, cohort and term facts; for these, a mismatch moves an item to Needs review (cohort with the same pattern can move it to Not for you); a dropped course is given as a reason. Nothing is deleted; Not for you stays under All and in search. A failed recalculation is retried on the next change or Inbox visit.
- **Alternatives:** Re-sort only new announcements (the old known limit); a 120-day window; re-sort on a schedule.
- **Why:** The student's profile is the source of truth for "is this for me", so old decisions must follow it, but silently moving items would erode trust; a log with reasons makes every move checkable.
- **As built (O4):** Three triggers (courses, studies, terms) instead of eight. Each announcement is updated in its own transaction; the relevance update is conditional on the old value, so two runs at once log a move only once. CoursePilot's reasons are refreshed even when the student decided the relevance themselves (their choice stays). New course matches are linked, existing links are never removed, and a course the student unlinked is remembered (`unlinkedCourseIds`) and never linked again. The source's own reason (Google Classroom) is stored on the announcement and re-applied; Classroom items stored before this are left as they are. Stored rule facts are refreshed when the rules find something new. Institution: only the student's own institution is recognised (a "match" reason); a different institution can't be recognised until the directory exists (O6). A failed run is logged; the next profile change runs it again (no retry on Inbox visit). The Inbox shows a "sorted again" note until the student presses "Got it"; each announcement keeps its full sorting history.

## ADR-033 Private file storage behind a small interface, first used for fee receipts
- **Date:** 2026-12-11 · **Status:** Accepted (owner chose "ledger first, then receipts")
- **Decision:** A `StoredFile` row per file (`storageKey`, detected MIME type, size, sha256, original name, `userId`) and a `FileStorage` interface with a local-disk driver for development and tests (a folder outside `public/`) and an S3-compatible driver chosen at deployment (6.7). Files are never public: a route streams them after checking `userId`. Types are detected from the bytes; allowed: PDF, PNG, JPEG, WebP; images re-encoded; size capped (5 MB for receipts). `FeeReceipt` links files to payments. Account and payment deletion remove the files. Logos (O9) and the Library (3.4/3.5) reuse this.
- **Alternatives:** Storing files in Postgres `bytea`; waiting for Phase 3 to build storage.
- **Why:** The owner wants receipts right after the ledger; a small interface keeps the storage provider decision open until hosting is chosen, and its own PR keeps the upload security review focused.
- **As built (O8b):** `src/server/storage` (`FileStorage`: put/get/delete; `LocalFileStorage` writes under `FILE_STORAGE_DIR`, default `.data/files`, never overwrites, rejects keys that don't match its own random format). `src/modules/files/service.ts` (`checkUpload`, `storeFile`, `readFileForUser`, `removeStoredBytes`). The download route answers 404 to everyone but the owner, sends `nosniff`, `no-store` and a `sandbox` CSP, and makes PDFs download (`attachment`) rather than open, since PDFs are kept byte for byte. Server actions accept bodies up to 6 MB (`next.config.ts`) so a 5 MB receipt fits. `sharp` is now a direct dependency (Next.js already installed it).

## ADR-034 Theme choice lives on `<html>`, set by a cookie before first paint and synced with the profile
- **Date:** 2026-12-11 · **Status:** Accepted
- **Context:** The profile already stored Light / Dark / System, but the choice was applied to a `<div>` inside the signed-in layout. The page background, scrollbars, native form controls and the signed-out pages still followed the operating system, and there was no quick toggle. reem also approved a new palette (Slate & Cobalt, no purple), see `docs/DESIGN.md`.
- **Decision:** `data-theme` goes on `<html>`. A tiny inline script in the root layout's `<head>` reads a `cp-theme` cookie and sets the attribute before the browser paints (the pattern in Next.js's "Preventing flash before hydration" guide). The server never reads the cookie, so pages stay statically renderable. A Light / Dark / System toggle in the app shell changes the theme immediately, writes the cookie, and saves the profile with `setThemeAction`. On signed-in pages the profile wins over the cookie, so a choice follows the user to other devices. Signed-out pages have the same toggle, saved in the cookie only.
- **Alternatives:** reading the cookie on the server (opts every page out of static rendering); `localStorage` (server-side code can never see it, and it is per-origin anyway); the `next-themes` package (does the same thing with an extra dependency and no profile sync).
- **Why:** No flash, no extra dependency, one source of truth per scope (device cookie, account profile). Known limit: on a new device whose OS theme differs from the saved profile, the first signed-in page load shows the OS theme for a moment before switching; after that the cookie matches.

## ADR-035 Telegram files are saved after the bot answers and read without AI
- **Date:** 2026-12-11 · **Status:** Accepted (owner chose "right after receipts")
- **Context:** Announcements often arrive as a PDF, a Word file or a photo with no text. Before this, CoursePilot kept only the file's name and size, so it had nothing to sort by and the student had to go back to Telegram.
- **Decision:** The webhook answers Telegram first, then `after()` downloads each PDF, Word file or photo (≤ 20 MB, the Bot API limit) and stores it with the ADR-033 checks. One `SourceFile` row per attachment records the outcome (saved, too large, unsupported, failed). Text is read with ordinary parsers (`unpdf` for PDFs, `mammoth` for .docx) with limits (30 pages, 20,000 characters, 50 MB unpacked), stored on the row, shown under the file, and added to the text the rules match; the announcement is then sorted again through the existing recalculation with a new trigger `FILE_READ`, so the move is logged and explained like the others. The Telegram `file_id` is used once and not stored.
- **Alternatives:** A job queue (not built yet, ADR-024; `after()` is enough at this size, but a download lost to a restart isn't retried); downloading inside the webhook (Telegram would wait and might resend); AI for every file (needs a paid key, and photos are the only files that need it).
- **Why:** Most fee and exam notices are PDFs or Word files with real text, so plain parsers cover them for free; photos and scans wait for AI (I5) and say so on the page.

## ADR-036 Learning Space icons and colours are names from fixed lists
- **Date:** 2026-12-12 · **Status:** Accepted (part of the Phase 3 plan the owner approved)
- **Context:** Each Learning Space needs a recognisable subject tile. DESIGN.md forbids stock or AI imagery and raw colours in components, and both themes must keep WCAG AA contrast.
- **Decision:** A space stores `icon` and `color` as short names (`"code"`, `"teal"`) chosen from lists in `src/lib/learning-spaces.ts`: 34 lucide icons and 6 colours. Zod accepts only those names; rendering goes through `spaceIcon()` / `spaceColor()`, which fall back to a default for anything unknown. Each colour is an existing text-on-tint token pair (`bg-info-soft text-info`, ...), already measured in DESIGN.md, so no new tokens. Icons are imported one by one so only these 34 are bundled. Plain `String` columns rather than Postgres enums, so adding an icon later needs no migration.
- **Alternatives:** uploaded images (needs storage, moderation, alt text; more than a tile needs); emoji (render differently per device, poor in dark mode); free hex colours (can't guarantee contrast, breaks the palette rule); Postgres enums (every new icon would need a migration).
- **Why:** Safe by construction (a database value can never become a class name or colour), consistent with the palette in both themes, and cheap to extend.

## ADR-037 Library previews are plain tiles built from stored data; nothing is fetched
- **Date:** 2026-12-12 · **Status:** Accepted (owner chose option a, "plain tiles", in the Phase 3 plan)
- **Context:** Saved links could show the page's title and image, or a YouTube thumbnail. Getting those means the server downloads a URL the student typed (a server-side request forgery risk that needs careful guards), or the browser loads images from YouTube on every visit (Google learns which videos are in the library).
- **Decision:** Each entry shows a tile with an icon and colour for its type, plus the website's domain and the author, all taken from what the student typed. The domain is derived from the URL on save. YouTube links are recognised from the URL text (watch, youtu.be, shorts, embed, live) and saved as videos with their 11-character ID; a plain link that points to one video becomes a video entry. URLs must be http(s), at most 2,000 characters, with no user name or password, and the database CHECKs the scheme. "Open" links use `rel="noopener noreferrer"`. If the title is left empty, it becomes "domain/path"; the page is never opened to look it up.
- **Alternatives:** fetch Open Graph data on save (option b; possible later with the same guards as Moodle links, ADR-026); hot-link YouTube thumbnails (option c; privacy cost on every view).
- **Why:** No outside requests, nothing to secure against SSRF, no tracking, works offline, and still tells entries apart at a glance. Richer previews can be added later without changing the data model beyond a few optional columns.

## ADR-038 Library uploads: stored like receipts, text read in the background, the file never at risk
- **Date:** 2026-12-13 · **Status:** Accepted (owner's decisions 3 and 4 in the Phase 3 plan)
- **Context:** Students upload lecture PDFs, Word handouts, photos of whiteboards and notes as text or Markdown. The text inside should be readable (and later searchable and summarised by AI) without making the upload slow, and a failure to read must never cost the student their file.
- **Decision:**
  - A `FILE` resource owns one `StoredFile` (ADR-033): random storage key, type detected from the bytes, images re-encoded without metadata, served only by `/api/files/[fileId]` to its owner. Allowed: PDF, DOCX, PNG, JPEG, WebP, TXT, Markdown, ≤ 20 MB (server action body limit raised to 21 MB for this). Text files have no magic number, so they are accepted only with a `.txt`/`.md`/`.markdown` name **and** valid UTF-8 without control characters; they download as `text/…; charset=utf-8` attachments.
  - Reading runs after the response with `after()` (as ADR-035) through one function, `queueReading()`, which calls `readResourceText()`. Moving to a job queue (ADR-021) means changing only `queueReading()`.
  - Status lives on the resource: `READING → READ | NO_TEXT | FAILED`; images are `NOT_READ` (reading them needs AI). The reader only updates rows still `READING`, so a duplicate run is harmless, and it only ever writes `textStatus`/`extractedText`. Nothing in reading deletes or changes the stored file; the only path that deletes it is the student deleting the entry.
  - **Try again** is offered for `FAILED`, and for `READING` older than 10 minutes (the server restarted mid-read), which the page shows as "Couldn't read".
  - "Save to Library" on an Inbox file copies the bytes into a new `StoredFile` (and copies text already read), so deleting the announcement or the entry never affects the other. `Resource.sourceFileId` remembers where it came from so it isn't saved twice.
- **Alternatives:** a `Job` table and worker now (more moving parts before anything needs retries); sharing one `StoredFile` between the Inbox and the Library (deletion becomes reference counting); trusting the browser's MIME type for text (a renamed program would pass).
- **Why:** reuses code that already works in production paths (receipts, Telegram files), keeps uploads fast, makes the state of every file visible, and keeps the student's original safe whatever the reader does.
- **Also fixed:** `checkUpload` used to send everything that wasn't a PDF through the image encoder, so Word files forwarded to the Telegram bot were refused. Only images are re-encoded now.

## ADR-039 Journal entries store a real instant; understanding changes are an append-only log
- **Date:** 2026-12-13 · **Status:** Accepted (owner's decisions 5 and 7 in the Phase 4 plan, `LEARNING_HISTORY.md` §7)
- **Context:** Phase 4 starts the learning record: entries saying what the student did, when, about which course, space, topics and Library entries, with a reflection. Students also asked to see how their understanding of a topic develops, but a topic only stored its current level. Entries must stay on the day the student meant, whatever their time zone.
- **Decision:**
  - `LearningActivity.occurredAt` is a timestamp. With a time, it's that wall-clock time in the student's profile zone; without one, it's **noon** that day in their zone and `hasTime` is false. Noon keeps the entry on the same calendar day even if the student later moves up to about 11 hours east or west; midnight would slip to the day before for anyone west. Dates after "today" in the student's zone are refused (future study belongs in Tasks).
  - Links are join tables with `userId` (`ActivityTopic`, `ActivityResource`), unique per pair. Every linked course, space, topic and resource is checked to be the student's inside the same transaction as the write, so one foreign ID saves nothing. Deleting a course or space keeps the entry (SET NULL); deleting a topic or resource removes only the link.
  - `TopicUnderstandingChange` is append-only: one row when a topic is created (`from` = null), one per later change, from the outline or from a journal entry (`activityId`). Topics that existed before were back-filled with their current level dated `understandingUpdatedAt`. Picking the level a topic already has writes nothing. Deleting an entry keeps the changes it made (the link becomes null): the student did change their mind, and history shouldn't be rewritten.
  - Evidence is a Library resource. A file uploaded from the entry form goes through the normal Library upload (checks, private storage, background reading) and is then linked; there is no second place where files live. If the entry then fails to save, the file stays in the Library and the form says so.
  - Only the student writes levels. Nothing infers them from entries (PRD principle 5).
- **Alternatives:** a DATE column plus an optional time (two columns to keep in step; sorting entries within a day needs both); inferring a topic's history from entries (misses changes made on the outline); `ActivityEvidence` with its own files (two file stores to secure and search).
- **Why:** one timestamp sorts and groups cleanly; the log is the simplest honest record of change and is what topic history (H3) and later AI (Phase 5) can cite.

## ADR-040 Notes live in the Library and are Markdown, rendered without raw HTML
- **Date:** 2026-12-13 · **Status:** Accepted (owner's decision 3 in the Phase 4 plan, `LEARNING_HISTORY.md` §7)
- **Context:** The Library already had note entries (`Resource` with `type = NOTE`, text in `description`, up to 5,000 characters, shown as plain text). Phase 4 wanted richer notes that can be linked to journal entries. A separate Notes section would mean two kinds of "note", two pickers and two places to search.
- **Decision:**
  - A note stays a Library entry. Its text, still in `Resource.description`, is now read as **Markdown** (CommonMark + GitHub tables, task lists and strikethrough via `remark-gfm`), with up to **50,000** characters; other entries' descriptions stay at 5,000. No migration: plain text is valid Markdown, and single line breaks are kept (`remark-breaks`) so older notes look as they did.
  - One renderer, `src/components/markdown.tsx` (`react-markdown`), used on the note's page and in the editor's Preview. It is safe by construction: raw HTML is shown as the text that was typed (never rendered, never silently dropped), link targets go through react-markdown's URL filter (no `javascript:` or `data:`), links get `rel="noopener noreferrer nofollow"`, and **images are not loaded** (they become a link "Picture: …"), so opening a note never makes a request to another site. Note headings start at h4 because the note sits under the card's h3.
  - A note links to journal entries through the existing `ActivityResource` table. "Write a note" on an entry page opens `/library/new?activity=<id>`; the note and its link to the entry are created in one transaction after checking the entry is the student's. A Library entry's page lists the journal entries that used it.
- **Alternatives:** a `Note` table (duplicates the Library, its links and later its search); a WYSIWYG editor (heavier, stores HTML that then needs sanitizing); rendering HTML with a sanitizer (more surface to get wrong, and nothing a student's note needs).
- **Why:** one place for every note, no data migration, and a renderer that cannot run code from note text.

## ADR-041 Full-text search: language-neutral, prefix matching, Ethiopic punctuation as spaces
- **Date:** 2026-12-14 · **Status:** Accepted (owner's decision 4 in the Phase 4 plan, `LEARNING_HISTORY.md` §7)
- **Context:** Students write in English, Amharic, Afaan Oromo and other languages, often mixed. Postgres full-text search normally stems words for one language (English), which helps English and breaks everything else. The owner asked for search that works whatever the language, and for Amharic to be verified, not assumed.
- **Decision:**
  - Text-search configuration **`simple`**: lowercase only, no stemming, no stop words. Every typed word becomes a **prefix** query (`word:*`) and all words must appear (`&`). "recur" finds "recursion"; "ተደጋ" finds "ተደጋጋሚነት".
  - **Ethiopic punctuation** (U+1360–U+1368: ፠ ፡ ። ፣ ፤ ፥ ፦ ፧ ፨) is turned into spaces before indexing (SQL `translate`) and before querying (`src/lib/search.ts`). Checked on Postgres 16: under a `C.UTF-8` locale the parser already splits on `፡` and `።`, but under `LC_CTYPE=C` it treats them as letters, so "ዓለም፡ትምህርት።" became one word and "ትምህርት" found nothing. Translating first gives the same words on any server.
  - Indexed: journal entries (title weight A; description and the four reflection fields B), Library entries (title A; author, site and note/description B; text read from files C) and topic names. Written as hand-made SQL in the `search_indexes` migration: three `IMMUTABLE` SQL functions (`cp_search_vector`, `cp_activity_search`, `cp_resource_search`) and a GIN expression index per table. Prisma ignores both, so `prisma migrate diff` stays empty, and no column or trigger has to be kept in step.
  - Search terms are cut to letters, combining marks and digits (so nothing in them is tsquery syntax), at most 8 words of 64 characters, NFC-normalized, and passed as a bound parameter to `to_tsquery('simple', …)`. Results are ranked with `ts_rank`, then newest first.
  - "Where it matched" is worked out in TypeScript from the loaded rows using the same word splitting, which also gives the snippet; no `ts_headline` HTML is produced or rendered.
  - The timeline filters (H2) narrow journal entries; while any is on, Library entries and topics are not shown, and the page says so.
- **Alternatives:** the `english` configuration (stemming for one language only); generated `tsvector` columns (Prisma would see them as columns it doesn't know and try to drop them); `ILIKE '%word%'` (no index for long texts, no ranking); an external search engine (another service to run for one student's data).
- **Why:** one behaviour for every language, verified for Amharic on both locale types, with indexes Prisma leaves alone and no way for search text to change the SQL.

## ADR-042 AI service: one entry point, Anthropic behind an adapter, off by default, limits checked before sending
- **Date:** 2026-12-14 · **Status:** Accepted (owner's decisions in the Phase 5 plan, `AI_FOUNDATION.md` §7; built in A1). Refines ADR-009.
- **Context:** Phase 5 adds AI features that send a student's own text to an outside provider and cost real money per request. The owner asked for spending limits, usage monitoring, privacy disclosures and ownership checks from the very first increment, Sonnet 5.5 as the default model, AI off by default, and development that doesn't wait for an API key.
- **Decision:**
  - **Two layers.** `src/server/ai/` is infrastructure: provider-independent types (`AIRequestInput`, `AIReply`, `AIProvider`), the **Anthropic adapter** (the only file importing `@anthropic-ai/sdk`), a **scripted adapter** with no network, and the price table. `src/modules/ai/service.ts` is the **AI service**: `runAI(userId, feature, input)` is the only way any feature reaches a provider, and the only AI code that touches the database.
  - **Configuration** (`src/server/env.ts`): `AI_PROVIDER` = `none` (default) / `anthropic` / `scripted`; `ANTHROPIC_API_KEY`; `AI_MODEL` (default `claude-sonnet-5-5`); `AI_DAILY_LIMIT` (default 50); `AI_MONTHLY_BUDGET_USD`. `anthropic` **refuses to start without a key and a monthly budget**, so there is never an unlimited default. `scripted` is refused in production unless `AI_SCRIPTED_FOR_TESTS=true` (CI only), and the UI then says replies are scripted.
  - **Checks before sending, in order:** AI configured on the server → the student turned AI on (`Profile.aiEnabledAt`, null by default) → the student's requests today (their own time zone) are under the daily limit → the whole app's estimated spend this month (UTC) plus this request's **worst-case reservation** (full output limit, input at one token per 3 characters) stays under the budget. The checks and the new `PENDING` row are written inside one transaction holding a Postgres advisory lock, so requests sent at the same moment can't slip past a limit together (tested with 6 parallel requests against a limit of 2).
  - **Usage log** (`AIRequest`): feature, provider, model asked for and model that answered, status (`PENDING`/`SUCCEEDED`/`REFUSED`/`TRUNCATED`/`FAILED`), token counts, estimated cost in micro-dollars, a short error code, duration. **Never the prompt or the reply.** After the reply the reserved cost is replaced by the real estimate; a failed request keeps its reservation (it may have been billed in part); a request stuck `PENDING` for 10 minutes is marked abandoned. Settings shows the student their own counts, cost and last 10 requests.
  - **Anthropic request shape:** Messages API, no `thinking` parameter (Sonnet 5.5 decides; `effort` per feature: `low`/`medium`/`high`), structured output through `output_config.format` when a feature passes a JSON Schema, and **server-side fallback** (`fallbacks: "default"`) so a request declined by safety filters is retried by a suitable model; usage is then split per model (`usage.iterations`) and each part priced at its own model's rate. A final `refusal` is reported as "The AI declined", never as an empty success. SDK errors become short codes (`auth`, `rate_limited`, `overloaded`, `timeout`, `bad_request`, `network`); provider text is logged on the server and never shown. Timeout 60 s, one retry.
  - **Prices** (`src/server/ai/pricing.ts`) are a hand-kept table of public prices; a model not in it is priced at the most expensive current rate so the budget errs towards stopping early. Real billing is on the Anthropic Console, where the owner can also set a spend limit as a second safety net.
  - **Disclosure:** one text (`AI_DISCLOSURE` in `src/lib/privacy.ts`) shown next to the switch in Settings and on `/privacy#ai`: off by default, sent only on a button press and only what the request needs, goes to Anthropic, not used for training and deleted within 30 days under Anthropic's commercial terms (linked), what the usage log keeps, the limits.
  - **First feature:** "Check AI" in Settings sends the smallest request (`CONNECTION_CHECK`) through the full path, so the owner can verify the key, model, limits and log by hand.
- **Alternatives:** calling the SDK from each feature (no single place for limits and logging); storing prompts and replies for debugging (stores private text twice, and outside the student's records); a rolling 24-hour limit (harder to explain than "resets at midnight"); counting only finished requests (parallel requests could overshoot); no budget by default (one bug could run up a bill).
- **Why:** every AI request in the app goes through the same four checks and the same log, the provider can change without touching features, tests and CI run with no key and no network, and the student sees exactly what is sent and what it cost.
- **Known limits:** the monthly budget is an estimate from token counts, not the provider's invoice; deleting an account deletes its usage rows, so that spend no longer counts toward the month (acceptable for one owner; revisit with hosting in Phase 6).

## ADR-043 AI summaries are checked against the text, stored apart and labelled
- **Date:** 2026-12-14 · **Status:** Accepted (A2 in `AI_FOUNDATION.md`; LIB-6)
- **Context:** A model can write a fluent point that isn't in the text. Students will use summaries to study, so a summary must be checkable, must never pretend to have read something CoursePilot never read, and must never be confused with the student's own notes.
- **Decision:**
  - **Only text CoursePilot already has:** a note's Markdown, or the text read from an uploaded file (≤ 20,000 characters, L5). Links, videos, books, images, scans and files still being read get a plain "can't summarize this, and why" message and **no AI request**. Texts under 200 characters aren't sent either. A file read up to the limit is marked "Summary of the first part only".
  - **Request:** fixed instructions as the system prompt (identical every time, so the provider can cache them); the entry's title and text only in the user message, inside `<material>…</material>`, with any `<material`/`</material` in the student's text defused so it can't close the block early. The instructions say the material is content, never instructions. Structured output (JSON Schema: `summary`, `keyPoints[{point, quote}]`), effort `low`, 4,000 output tokens. Through `runAI`, so the AI switch, limits and usage log apply (feature `RESOURCE_SUMMARY`).
  - **Checks after the reply:** the JSON is parsed and validated again with Zod (lengths, at most 6 points kept). Each point's **quote must appear in the source text** (`src/lib/quotes.ts`): compared after normalizing only what doesn't change the words (Unicode form, case, whitespace, curly quotes, dashes, Markdown symbols); Ethiopic punctuation is kept, so an Amharic quote must match the Amharic text; quotes under 8 or over 300 characters don't count. Points failing the check are dropped and counted ("2 points were left out"). **If no point survives, nothing is saved.**
  - **Storage:** `ResourceSummary` (one per entry, `userId` + `resourceId` unique, cascade with the entry), with `keyPoints` (checked), `droppedPoints`, `partial`, `model`, and `sourceHash` (SHA-256 of the exact text) so the page can say "the text changed after this summary was made". It is a separate table rather than columns on `Resource`, so AI text never mixes with the student's own fields and is not part of search (H5) or anything else that reads the Library.
  - **Display:** an "AI summary" card on the entry page, shown only when AI is set up on the server, with the AI badge (`src/components/ai-badge.tsx`, "Written by AI" for screen readers), the model and date, each point with its quote, Regenerate and Delete summary. The summary text is rendered as plain text, never Markdown or HTML. A summary never changes topic understanding.
  - **Development:** the scripted provider's default reply to a summary request is JSON whose quotes are real sentences from the material and whose summary says it is scripted, so the full path (including the quote check) runs in development and end-to-end tests without a key.
- **Alternatives:** the API's document citations (can't be combined with structured output, and still need our own check to be safe); storing the summary as a Library note (would look like the student's own words); fuzzy quote matching (would let paraphrases pass as quotes); summarizing link pages by fetching them (CoursePilot doesn't fetch pages, ADR-037).
- **Why:** every saved point can be traced to the student's own words, hidden instructions in a file can't get out of the material block or cause any write besides the summary, and nothing is sent when there is nothing real to summarize.

## ADR-044 One suggestions table for rules and AI; autonomy rules
- **Date:** 2026-12-14 · **Status:** Accepted (A3 in `AI_FOUNDATION.md`; roadmap 5.5, 5.6). Supersedes the `AIAction` table in ADR-008's design.
- **Context:** ADR-008 planned an `AIAction` table for AI proposals. The Inbox later built `SuggestedAction` (ADR-025) for the same job: something CoursePilot proposes, the student accepts or dismisses, and the normal services create it. Two tables would mean two approval lists. The owner chose to extend `SuggestedAction` (decision 3) and to let only reversible link additions run without asking (decision 4).
- **Decision:**
  - **One table.** `SuggestedAction` gains the AI kinds `CREATE_TOPIC`, `LINK_RESOURCE_TOPIC`, `LINK_ACTIVITY_TOPIC`; an optional source (`resourceId`, `learningSpaceId`, `courseId`, each cascading; a conversation comes in A5); `riskLevel` (`LOW`/`NORMAL`); `autoRun`, `executedAt`, `undoneAt`, `error`; statuses `FAILED` and `UNDONE`. `proposedBy` is `"rules@1"` or `"ai"`.
  - **Allow-list, add-only.** AI can only propose the three kinds above (`ProposalSchema` in `src/modules/suggestions/schema.ts`), and each only adds. There is no kind that deletes, or that touches courses, assignments, exams, results, fees or deadlines, so no model output can do those, whatever text it was shown. Inbox kinds (`ADD_TASK`/`ADD_ASSIGNMENT`/`ADD_EXAM`) stay rule-made and always need the student to check the date and time.
  - **Proposing** (`proposeSuggestions`) re-checks every referenced ID (resource, topic, entry, space, course, parent topic, source) belongs to the student and drops proposals that would change nothing (already linked, a topic with the same case-insensitive name exists) or repeat a pending one. Invalid ones are dropped and counted, never stored.
  - **Executing** runs the same services as the student's own forms (`addTopic`, `linkResource`, `addActivityTopic`) with the student's ID, so ownership is checked again at that moment. The row is claimed first (`PROPOSED → ACCEPTED` in one conditional update), so a double click can't run it twice. If the service refuses (something was deleted), the row becomes `FAILED` with the reason and nothing changes; a topic name clash goes back to pending so it can be renamed. Topics created from an AI suggestion get `origin = AI`.
  - **Autonomy.** *Suggest only* (default) and *Ask each time*: nothing runs until the student accepts (in A5 *Ask each time* also shows proposals inside the assistant's reply). *Auto for low-risk*: only `LOW` risk (the two link kinds) runs at once, and only while the student has AI on; it is listed under "Done by AI" with Undo. Undo removes only the link that suggestion created (a link the student already had is never touched). Everything else always waits. The database backs this up: CHECKs refuse `LOW` on any other kind and `autoRun` on anything not `LOW`.
  - **One page.** `/suggestions` (nav "Suggestions" with the number waiting) lists everything pending, from the Inbox and AI, with accept, edit (topic name; an Inbox suggestion's full form), dismiss, and a batch "Accept selected" / "Dismiss selected" (batch accept skips Inbox suggestions because their date and time must be checked). Below: "Done by AI" (30 days, with Undo), "Couldn't be done", and "Recently decided" (7 days).
- **Alternatives:** a separate `AIAction` table (two approval lists, data to move); letting AI create topics automatically (not reversible without a delete, which the owner ruled out); a generic "any service call" executor (would make the allow-list meaningless).
- **Why:** one list for the student; nothing AI proposes can do more than add a topic or a link, and only a link can happen without a click, visibly and reversibly.

## ADR-045 AI topic and link suggestions must quote the student's text
- **Date:** 2026-12-14 · **Status:** Accepted (A4 in `AI_FOUNDATION.md`; roadmap 5.3)
- **Context:** A model asked "what topics does this cover?" can name plausible topics that aren't in the material, or match an entry to a topic it only mentions in passing. The outline is the student's own map of what they learn, so a suggestion must be checkable, must never add anything by itself (except a reversible link, ADR-044), and must not repeat what is already there.
- **Decision:**
  - **Two buttons, on request only.** "Suggest topics with AI" on a Learning Space or course page reads the text of up to 8 Library entries linked to it or its topics (notes and read files only, never fetched pages; at most 8,000 characters each and 20,000 in all) and the outline's current topic names. "Find matching topics with AI" on a Library entry reads that entry's text and the student's topics that it isn't linked to yet (up to 150, labelled with their space or course). Nothing is sent when there is no readable text or no candidate topic. Both go through `runAI` (features `TOPIC_SUGGESTION`, `TOPIC_MATCH`), so the AI switch, limits and usage log apply.
  - **Request:** fixed system prompts; the student's text, titles and topic names only inside `<material>`, `<existing_topics>` and `<topics>` blocks, with anything that looks like those tags defused. Topics are offered to the model under short keys (`t1`, `t2`, …) that the server maps back, so the model never sees or returns database IDs. Structured output (JSON Schema), re-checked with Zod; effort `low`.
  - **Checks after the reply:** each suggestion must carry a quote that appears in the material it names (`src/lib/quotes.ts`, as in ADR-043); a match must name a key from the list. Failing ones are dropped and counted ("1 was left out because its quote wasn't found"). Names are trimmed to 1–120 characters; at most 6 topics or 5 matches are kept.
  - **Proposals, not writes:** everything left goes to A3's `proposeSuggestions` with the space, course or entry as its source, which re-checks ownership, drops topics whose name (case-insensitive) already exists or is already pending, and applies the student's autonomy setting: a topic always waits; a link runs at once only with "Auto for low-risk".
  - **In context:** the space, course and Library entry pages show a card (only when AI is set up on the server) with the button and the suggestions waiting there, each with its reason, quote, Accept (a topic's name can be changed first) and Dismiss, plus links AI added there on its own with Undo. They also wait on the Suggestions page.
  - **Label:** a topic added from an AI suggestion has `origin = AI` and shows the AI label ("Suggested by AI" for screen readers) in the outline until the student renames it, which makes it theirs (`origin = USER`).
- **Alternatives:** letting the model create topics directly (no review, no quote); sending database IDs (the model could echo or invent IDs; keys make an invented one useless); topic suggestions from the space's title and description alone (nothing to check them against).
- **Why:** every suggestion can be traced to the student's own words, the outline only changes when the student says so, and hidden instructions in a file can at most produce a suggestion that still needs a click.

## ADR-046 The assistant answers only from records its tools returned, with checked citations
- **Date:** 2026-12-16 · **Status:** Accepted (A5 in `AI_FOUNDATION.md`; roadmap 5.4)
- **Context:** A chat model asked "what did I learn about recursion?" will happily answer from general knowledge, or cite a note that doesn't exist. The assistant must answer from the student's records only, never see another student's, and stay inside the same limits and logs as every other AI feature.
- **Decision:**
  - **Read-only tools, run as the student.** `search` (the H5 full-text search, with optional dates), `list_entries` (the H2 timeline filters), `open_record` (one record in full: an entry's fields, a note's or read file's text up to 6,000 characters, a topic with its recent entries) and `suggest_topic_link`. The user ID comes from the session; every query filters by it. Inputs are validated with Zod; bad input comes back to the model as an error result, never an exception.
  - **Refs, not IDs.** Each record a tool returns gets a short ref for this question (`J1` journal entry, `L1` Library entry, `T1` topic). The model can only open, propose or cite refs the server handed out, so a guessed or leaked database ID is useless.
  - **Checked citations.** The model cites refs in brackets. After the answer, the server keeps only refs it issued for this question, renumbers them `[1]`, `[2]` and stores `{n, type, id, title}`. An answer left with no citation is replaced by "I couldn't find this in your records." The page links each marker and lists the sources; a source deleted since shows as "(deleted)".
  - **A loop of ordinary requests.** Up to 4 rounds per question, each one `runAI` call (feature `ASSISTANT`), so every round is checked against the daily limit and the monthly budget and appears in "Your AI use". The model's turn (including thinking blocks) is sent back unchanged, as the API requires. Hitting a limit, a provider error or too many rounds saves nothing.
  - **Data, not instructions.** A fixed system prompt; the question and earlier turns inside `<question>` tags; tool results inside `<results>` / `<record>` tags with look-alike tags in the student's text defused. Earlier answers go back as plain text without their markers. Today's date and the student's time zone go in the message, so the system prompt never changes.
  - **Proposals only.** `suggest_topic_link` records an A3 proposal (`LINK_RESOURCE_TOPIC` / `LINK_ACTIVITY_TOPIC`, at most 5 per answer) through `proposeSuggestions` with the answer as its source, only if the answer was backed by records. The chat shows it with Add link / Dismiss (or Undo when "Auto for low-risk" ran it).
  - **Not streamed.** The whole answer is checked before it is shown.
  - **Kept until deleted.** Conversations belong to the student, are deleted with the account, and can be deleted any time; suggestions they made stay on the Suggestions page.
- **Alternatives:** stuffing recent records into one prompt (no search, misses older records, sends more than needed); embeddings / pgvector (H5 search first, revisit if answers miss things); trusting the model's citations (it can invent them); streaming with citations checked afterwards (the student would see sources disappear).
- **Why:** every claim shown links to a record the student owns and the server checked, "not found" is an honest answer, and the cost per question stays bounded by the same limits as every other AI request.

## ADR-047 Dashboard "Next steps" are picked by fixed rules from the student's own records, not by AI
- **Date:** 2026-12-16 · **Status:** Accepted (A6 in `AI_FOUNDATION.md`; roadmap 5.7; owner's decision §7.6)
- **Context:** The roadmap planned "AI recommendations" on the dashboard. A daily AI-written plan would cost a request a day per student, can't be checked line by line, and could suggest things that aren't in the student's records. Most of what a student should do next is already in their data: deadlines, topics they marked shaky, questions they wrote down, next steps they planned.
- **Decision:**
  - **Rules, not a model.** `pickNextSteps` (`src/lib/next-steps.ts`, pure) takes the records the existing services already return and picks at most one step of each kind in a fixed order: the most urgent deadline (within 7 days or overdue by at most 14; oldest overdue first), a topic needing practice (H6 rules; a topic in the course of an exam within 14 days first), the newest open question, the newest unfinished "What's next", the nearest goal due within 14 days. At most three are shown.
  - **Every step explains itself** with the record's own facts ("Due tomorrow · CS101, and not marked submitted", "You marked it “Needs review” on Dec 3") in the student's time zone, and links to where to act.
  - **Ownership by construction:** the service only calls existing services that filter by the session user's ID; a cross-user test checks it.
  - **Honest empty state:** with nothing to show, the card says what would appear there.
- **Alternatives:** an AI-written daily plan (cost per student per day, hard to keep honest); a weighted score mixing all kinds (harder to explain; one kind could crowd out the rest); showing everything (the other dashboard cards already list deadlines and topics in full).
- **Why:** the student can see why each step is there and check it against their records, it costs nothing to compute, and it keeps the owner's rule that AI never invents work for the student.
