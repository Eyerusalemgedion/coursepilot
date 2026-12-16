# Development Roadmap and Backlog — CoursePilot

Status legend: ✅ Done · 🟡 In progress · ⬜ Planned. Update this file in the same commit as the work.

_Last updated: 2026-12-16 (Phase 6 plan proposed in `TESTING_AND_RELEASE.md`; CI confirmed running; Gemini added as a second AI provider, ADR-048)_

## Phase overview

```mermaid
flowchart LR
  P1[Phase 1<br/>Foundation] --> P2[Phase 2<br/>Academic Hub]
  P1 --> P3[Phase 3<br/>Learning Hub]
  P2 --> P4[Phase 4<br/>Learning History]
  P3 --> P4
  P4 --> P5[Phase 5<br/>AI Foundation]
  P5 --> P6[Phase 6<br/>Testing & Release]
```

Phase 3 depends only on Phase 1, so it could run in parallel with Phase 2. Phase 2B (Academic Inbox, proposed) sits between Phase 2 and Phase 3 and borrows small foundations from Phases 3 and 5; see its section below. Phase 4 needs courses (2) and spaces/topics/resources (3). AI (5) needs data to work on (4).

## Phase 1 — Foundation

| # | Item | Depends on | Status |
|---|---|---|---|
| 1.1 | Repository audit (`docs/REPOSITORY_AUDIT.md`) | — | ✅ |
| 1.2 | Product + technical docs, CLAUDE.md, README | 1.1 | ✅ |
| 1.3 | Tooling: `typecheck` + `test` scripts, Vitest, Zod, env validation | — | ✅ |
| 1.4 | Database: Prisma + Postgres (Docker for local), User/Profile + auth tables, first migration | 1.3 | ✅ |
| 1.5 | Authentication with Better Auth: sign up, sign in, sign out, `requireUser()` | 1.4 | ✅ |
| 1.6 | App shell: sidebar/mobile nav, skip link, theme, "Coming soon" pages | 1.3 | ✅ |
| 1.7 | Dashboard layout with real empty states | 1.5, 1.6 | ✅ |
| 1.8 | Profile & preferences page | 1.5 | ✅ |
| 1.9 | Site basics: 404, error page, metadata, favicon, robots.txt, sitemap | 1.6 | ✅ |
| 1.10 | CI: GitHub Actions running lint, typecheck, tests on PRs | 1.3 | ✅ runs lint, typecheck, unit/integration tests, migrations, seed and E2E on every PR and on `main` |
| 1.11 | E2E smoke test (Playwright): sign up → dashboard | 1.7 | ✅ |
| 1.12 | Password reset by email (needs an email provider) | 1.5 | ⬜ planned in Phase 6 as R7 |
| 1.13 | Adopt the user's existing dashboard design, if one exists outside the repo | 1.7 | ⬜ waiting on owner |
| 1.14 | UI toolkit: shadcn/ui setup, Lucide icons, shadcn token names, design skills (`.claude/skills`) | 1.6 | ✅ |
| 1.15 | Automated accessibility checks (axe in Playwright) + WCAG 2.2 AA checklist (`ACCESSIBILITY.md`) | 1.6 | ✅ |
| 1.16 | Visual identity: Slate & Cobalt palette (no purple), designed light + dark themes, Light/Dark/System quick toggle with no flash (`DESIGN.md`, ADR-034) | 1.14 | ✅ |
| 1.17 | Imagery: onboarding hero, empty-state illustrations, institution initials badge (rules in `DESIGN.md`). Subject tiles and resource previews come with Learning Spaces / Library in Phase 3 | 1.16 | ✅ |

**Milestone M1:** a new user can register, sign in, see an honest empty dashboard and edit their profile; CI green.

## Phase 2 — Academic Hub
| # | Item | Status |
|---|---|---|
| 2.1 | Institutions (user-entered, never "verified") | ✅ `/academic/studies`; `verified` is never set from a form |
| 2.2 | Programs, academic years, terms | ✅ programs (faculty, department, current year of study, status), academic years, terms optionally under a year; `getAcademicProfile()` for later features (ADR-016) |
| 2.3 | Courses (code, description, credits, status) | ✅ list, detail, create/edit/delete, optional term |
| 2.4 | Assignments and assessments (+ user-entered results) | ✅ assignments (due date, status, weight); exams/quizzes with date, location, weight; user-entered results (score/out of, grade, feedback); "grade so far" per course |
| 2.5 | Tasks, study sessions, events | ✅ `/tasks`: add, tick off, edit, delete; optional course link; length for sessions/events |
| 2.6 | Calendar views (month/week/agenda) | ✅ month and week views (`?view=week`) at `/tasks/calendar`; agenda list on phones |
| 2.7 | Dashboard academic cards wired to real data | ✅ all Phase 2 cards show real data; "Course progress" = assignments submitted + grade so far per active course |
| 2.8 | In-app reminders | ✅ set on assignments, exams and tasks (relative or a chosen time); `/reminders` with dismiss/snooze; banner when due. No email/push yet (ADR-018) |

**M2:** a student can model their semester and see real deadlines on the dashboard.

## Phase 2B — Academic Inbox (approved 2026-12-11, in progress)

Collects announcements from sources the student authorizes (Telegram, email, Moodle, Google Classroom, university sites), shows what is relevant to them with reasons, and suggests tasks/calendar items they confirm. Full audit, API research and design: [`ACADEMIC_INBOX.md`](ACADEMIC_INBOX.md). Approved by the owner on 2026-12-11 (order as below; their university uses Telegram, Moodle and Google Classroom). Runs after Phase 2 and before Phase 3, pulling small Phase 3/5 foundations (storage, `Resource`, `AIService`, `AIAction`) forward when an increment needs them.

| # | Item | Depends on | Status |
|---|---|---|---|
| I0 | Academic profile for matching (Institution, Program with faculty/department/year of study) | 2.1, 2.2 | ✅ done in Phase 2 (`getAcademicProfile`, ADR-016) |
| I1 | Inbox data model + `/inbox` UI + "Paste an announcement" + rules extractor + matching with reasons + Needs review | I0 | ✅ `/inbox` (For me / Needs review / All / Saved, search and filters), detail page with original + stated/guessed facts + reasons, corrections (relevance, category, course links), save, read/unread, duplicate check, dashboard card |
| I2 | Ingestion foundation: one `ingestMessage` for every source, idempotent by source message ID, same-text merging; `Job` table + worker (ADR-021) | I1 | 🟡 ingest done; `Job` table deferred until file downloads or scheduled syncs need it (ADR-024) |
| I3 | Telegram forward-to-bot (account linking, webhook/polling, original links, attachments ≤ 20 MB) | I2, storage (3.5) | ✅ linking with one-time code, webhook with secret check, dev polling script, original links, file names recorded (files not downloaded until storage exists). Setup: `TELEGRAM_SETUP.md` |
| I4 | Suggestions via `SuggestedAction` (ADR-044) + approval UI, deadline-change diffs, save attachments to Library | I3, 5.5, 3.4 | 🟡 suggestions done: `SuggestedAction` table (ADR-025), rules propose an assignment, exam or to-do from a dated announcement; the student edits and confirms each one. Saving an announcement's file to the Library is done (L5). Not yet: deadline-change diffs (needs I5) |
| I5 | AI extraction and summaries (stated vs inferred, quotes), duplicate/conflict hints | I4, 5.1 | ⬜ |
| I6 | Email forwarding address, Moodle calendar `.ics` URL, RSS/iCal web feeds | I2 | 🟡 Moodle calendar link (any iCal link works) done: added in Settings, stored encrypted, checked on add, with "Check now", and again when the Inbox is opened if older than 6 hours (ADR-026). Not yet: email forwarding (needs an inbound email provider), RSS feeds, background sync without opening the app (needs the job runner, ADR-021) |
| I7 | Telegram automatic collection where an admin adds the bot | I3, deployment | ⬜ |
| I8 | Outlook (Graph `Mail.Read`) and Gmail (`gmail.readonly`) OAuth sync | I2, ADR-023 | ⬜ |
| I9 | Google Classroom (read-only) and Moodle web services (per site) | I8 | 🟡 Google Classroom done: read-only OAuth (PKCE, encrypted refresh token), course list with include/link per course, announcements (30 days) and upcoming coursework into the Inbox, checked on connect, "Check now" and when the Inbox is opened if over 3 hours old (ADR-027). Setup: `GOOGLE_CLASSROOM_SETUP.md`. Not yet: Moodle web services, Classroom materials posts |
| I10 | University-specific adapters on request, advanced intelligence | I6 | ⬜ |

**M2B:** a student can forward a Telegram announcement or paste one, see whether it concerns them and why, and turn a deadline in it into a task with one confirmation.

## Phase 2C — Onboarding, academic records and fees (approved 2026-12-11)

Helps a student understand CoursePilot before signing up, set up their studies quickly (or skip it), keep a history of added and dropped courses, sort Inbox announcements by their full profile, and keep a private record of fees. Audit, design and the owner's decisions: [`ONBOARDING_AND_ACADEMIC_RECORDS.md`](ONBOARDING_AND_ACADEMIC_RECORDS.md); ADR-028 to ADR-033. Built in this order, one PR each; any change to the order is explained to the owner first.

| # | Item | When | Depends on | Status |
|---|---|---|---|---|
| O1 | Landing page: features with real Available / Coming soon labels, how AI works, what we collect and why; `/privacy` draft (pulls 6.5 forward) | MVP | — | ✅ landing sections built from `navigation.ts` (`PUBLIC_FEATURES`) and `src/lib/privacy.ts` (one list for landing + `/privacy`); privacy note under sign-up; `/privacy` in sitemap and axe tests |
| O2 | `Program.cohort`; current term from term dates; richer `getAcademicProfile` | MVP | 2.2 | ✅ "Batch or cohort" on programs; current terms and academic years worked out from their dates in the student's time zone (`src/lib/terms.ts`), shown on Academic; `getAcademicProfile` returns cohort, current years and terms |
| O3 | Course history: `CourseChange` log, Drop / Re-add with dates, history page by term, dropped items hidden from upcoming lists; Delete with typed confirmation (ADR-029) | MVP | 2.3 | ✅ "Added on" when adding; edits to title, code, credits, term and status logged; Drop (date + note) keeps every record, dismisses pending reminders and hides open items from deadlines, dashboard and calendar (still on the course page and the Tasks page); Re-add; `/academic/courses/history` by term; Delete in a "Danger zone" after typing the title. Existing courses back-filled with an "Added" entry |
| O4 | Inbox matches institution, faculty, cohort, term and dropped courses; recalculates all announcements after any profile or course change, with a logged reason per change (ADR-032) | MVP | O2, O3, I1 | ✅ Rules read faculty/college, batch/section and semester/season; matcher compares them with Studies, names the student's own institution, and says when a course was dropped. Saving or deleting a course, term, institution, program or academic year re-sorts the whole Inbox after the page is sent (`after()`); each move is logged (`AnnouncementRelevanceChange`), shown in a "sorted again" note on the Inbox and in each announcement's "Sorting history". The student's own choices, read/saved marks, originals and existing course links never change |
| O5 | Guided manual setup (`/setup` + dashboard card), skippable, no AI dependency (ADR-028) | MVP | O2 | ✅ `/setup?step=institution|program|term|courses|done`: step indicator with live status, "Save and continue" through the normal forms and actions, "Skip for now" on every step, opens at the first empty step; courses added one at a time (current term preselected). Dashboard card "Set up your studies" with a checklist computed from real rows; disappears when all four are done or after "Hide this" (`Profile.onboardedAt`); setup stays linked from Academic → Your studies |
| O6 | Institution search: own entries + curated, growable directory (ADR-030) | MVP | O5 | ✅ `InstitutionDirectoryEntry` + `Institution.directoryId`; 10 Ethiopian universities in `prisma/data/institutions.ts` (names and short names only; websites left empty until checked), loaded by `npm run db:seed` (also in CI). One search box (setup step and Your studies) lists "Your institutions" and "Directory"; Add copies the entry into the student's own row; "Not in the list? Add it yourself" keeps the typed name. Rows show "From directory" or "Added by you" |
| O7 | "Paste your course list" (rules, review before saving) | MVP | O5 | ✅ On the setup courses step: `parseCourseList` (`src/lib/course-list.ts`) finds codes, titles and credits per line (any-case code at line start, upper-case elsewhere; one trailing number = credits, two = left empty), keeps the pasted line, lists lines without a code as "not recognised", skips header rows and repeats, max 40 rows. Review table: tick/untick, edit code/title/credits, one term for all (current term preselected); codes the student already has come unticked. "Add these courses" validates every row like the normal form and saves all or nothing (`createCourses`), each with an "Added" history entry |
| O8a | Fee ledger: fees, payments, dates, history, derived balances, due dates on calendar, reminders; no payment gateway (ADR-031) | Right after O7 | O2 | ✅ New **Fees** section (`/fees`, `src/modules/fees`): add a fee (name, kind, amount, 3-letter currency, optional term and due date), record payments, discounts/scholarships and refunds with method and reference, remove a wrong entry. Balance and status are computed on every read (`src/lib/fees.ts`, amounts in whole cents); totals per currency, no conversion. Due dates show on the calendar and the deadlines page; fee reminders count back from 09:00 on the due date. Every page says it is the student's own record; no payment gateway |
| O8b | Private file storage + receipt attachments (ADR-033; first slice of 3.5) | Right after O8a | O8a | ✅ `StoredFile` + `FeeReceipt`; `FileStorage` interface with a local-folder driver (`.data/files` by default, `FILE_STORAGE_DIR`); S3-compatible driver still to come with hosting (6.7). Up to 5 receipts per payment: PDF, PNG, JPEG or WebP, ≤ 5 MB, type read from the bytes, images re-encoded without metadata, 40-megapixel cap. Served only by `/api/files/[fileId]` after an owner check (404 for anyone else); PDFs download, images open with a sandboxing CSP. Deleting a receipt, payment or fee removes the files |
| O8c | Telegram files: save files forwarded to the bot (≤ 20 MB) privately and read the text of PDFs and Word files without AI; photos and scans wait for AI (I5) | Right after O8b (reem, 2026-12-11) | O8b, I3 | ✅ After the bot answers (`after()`), each PDF, Word file or photo forwarded to it is downloaded through the Bot API (≤ 20 MB, read in a stream that stops at 20 MB) and stored with the O8b checks; video, audio and other types are listed as "not saved" with the reason. Text of PDFs (`unpdf`, first 30 pages) and Word files (`mammoth`, refused if it would unpack past 50 MB) is read without AI, shown under the file, and the announcement is sorted again with it (logged as "after CoursePilot read the attached file"). Photos and scans need AI (I5). Not yet: suggestions from dates in the file, files from Classroom or pasted messages, retry of a failed download |
| O9 | Institution logo upload | Later | O8b, O6 | ⬜ |
| O10 | AI-assisted setup (quotes required, checked on the server) | Later | 5.1, O7 | ⬜ |
| O11 | Inbox suggests fee entries from fee announcements | Later | O8a, I4 | ⬜ |

**M2C:** a new student understands the product before signing up, can describe their term and courses in a few minutes without being forced to, records fees and receipts privately, and the Inbox explains its sorting using their batch, term and course changes.

## Phase 3 — Learning Hub
Plan and open questions: [`LEARNING_HUB.md`](LEARNING_HUB.md) (approved 2026-12-12 with the owner's decisions; increments L1–L6 map to the items below, each reviewed before the next). **All six built** (L6 = 2026-12-13).

| # | Item | Status |
|---|---|---|
| 3.1 | Learning Spaces + goals | ✅ L1: spaces with subject icon + colour (ADR-036), goals (open/done/dropped, target date), archive, dashboard card |
| 3.2 | Topics/subtopics with understanding status | ✅ L2: one level of subtopics, five understanding levels set only by the student, counts on space cards |
| 3.3 | Link spaces ↔ courses | ✅ L3: link/unlink from the space page, linked spaces and a topic outline on each course page |
| 3.4 | Library: URL, YouTube, book, course, note entries | ✅ L4: plain preview tiles (ADR-037), type filter + search, links to spaces/courses/topics, resources on space and course pages |
| 3.5 | Object storage + file upload | ✅ L5 (local storage driver from O8b, ADR-033): Library uploads of PDF, Word, PNG, JPEG, WebP, TXT and Markdown up to 20 MB, image preview, download, "Save to Library" from an Inbox file. S3-compatible driver still waits for hosting (6.7) |
| 3.6 | Processing jobs + status display (text extraction) | ✅ L5 (ADR-038): text read with `after()` (no job table yet), states Reading / Text ready / No text found / Couldn't read / Not read (images), Try again. A job queue (ADR-021) can replace `queueReading()` later |
| 3.7 | Quick Capture from dashboard | ✅ L6: one box on the dashboard; a web address (or bare `example.com/page`, read as https) becomes a link or YouTube video, other text is kept as an "Other" entry (a long one as a note); non-web schemes are refused; nothing is fetched (ADR-037) |
| 3.8 | Dashboard personal-learning cards wired to real data | ✅ L6: Learning Spaces and goals (L1), Goals due soon (open goals overdue or due within 14 days, archived spaces left out), Saved resources (5 newest), Topics that need review (only what the student marked). Recent activity followed in Phase 4 (H2) and Continue learning in H6; projects are deferred until after Phase 5 (card badge "After Phase 5") |

## Phase 4 — Learning History
Plan and open questions: [`LEARNING_HISTORY.md`](LEARNING_HISTORY.md) (approved 2026-12-13 with the owner's decisions in §7; increments H1–H6 map to the items below, each reviewed and merged before the next). One "Journal" section holds timeline, topics, questions and search.

| # | Item | Status |
|---|---|---|
| 4.1 | Learning Journal: record activity with multi-links + reflection | ✅ H1: `/journal` (list, record, entry, edit, delete), course/space/topics/Library links, reflection, optional understanding change per topic logged in `TopicUnderstandingChange` (back-filled), evidence upload saved to the Library first, "Record learning" from dashboard/course/space/topic, one "Journal" menu item (`/history` redirects) (ADR-039) |
| 4.2 | Notes (Markdown) linked to topics/resources/activities | ✅ H4: Library notes are Markdown (up to 50,000 characters) with Write/Preview, rendered safely (raw HTML shown as text, no images loaded, ADR-040); "Write a note" on a journal entry saves the note to the Library and attaches it; a Library entry page lists the journal entries that used it. Existing notes unchanged |
| 4.3 | Chronological timeline with filters | ✅ H2: day groups in the student's zone, filters by type, course, space, topic (incl. subtopics) and date range in the URL, keyset paging, dashboard "Recent activity", Journal cards on course and space pages |
| 4.4 | Topic-based history | ✅ H3: Journal tabs (Timeline · Topics); `/journal/topics` lists every topic by space/course with entry count and last entry; `/journal/topics/[id]` shows understanding over time (the H1 log), entries about the topic or its subtopics, what confused you, subtopics, and Library entries linked to it or used in its entries. Linked from outlines, entries and timeline topic chips |
| 4.5 | Full-text search (Postgres) | ✅ H5: Journal → Search (`/journal/search?q=`) over journal entries, Library entries (notes and text read from files included) and topics; language-neutral (`simple`) with prefix matching, every word required, Ethiopic punctuation treated as spaces, ranked; shows which field matched with the word marked; timeline filters narrow entries (ADR-041) |
| 4.6 | Unresolved questions + topics needing practice | ✅ H6: Journal → Questions (open / resolved; "Mark resolved" with an optional answer, Reopen; also on the entry page). "Needs practice" on the Topics tab: topics marked Needs review, or Studying for 14+ days with no Practiced entry in the last 14 days (archived spaces and dropped courses left out), with "Record practice" |
| 4.7 | Continue Learning / resume | ✅ H6: "Continue" on an entry opens a new entry with the same course, space, topics and Library entries ticked, shows its next steps and Library entries, and records which entry it continues (`continuesId`); dashboard "Continue learning" lists entries with next steps not yet continued |
| 4.8 | Skills, projects, evidence (minimal) | ⬜ deferred until after Phase 5 (owner, 2026-12-13); evidence on entries comes with H1 as linked Library resources |

## Phase 5 — AI Foundation
Plan and open questions: [`AI_FOUNDATION.md`](AI_FOUNDATION.md) (approved 2026-12-14 with the owner's decisions in §7: Sonnet 5.5 default, AI off by default, one PR at a time; increments A1–A6 map to the items below: A1 = 5.1, A2 = 5.2, A3 = 5.5 + 5.6, A4 = 5.3, A5 = 5.4, A6 = 5.7). A1–A4 built 2026-12-14, A5 and A6 2026-12-16: Phase 5 complete.

| # | Item | Status |
|---|---|---|
| 5.1 | Provider-independent `AIService` + config + usage logging | ✅ A1: `runAI` with Anthropic and scripted adapters, off by default per student, daily limit + monthly budget checked before sending, `AIRequest` usage log (no content), Settings switch with disclosure, "Check AI" and "Your AI use" (ADR-042) |
| 5.1b | Second provider: Google Gemini | ✅ Gemini adapter (JSON, tools, errors), `AI_PROVIDER=gemini`, provider picked per student in Settings with consent per provider, Gemini prices, Gemini disclosure (free tier may be used for training: made-up data only), `npm run ai:smoke` live check. Default provider unchanged (ADR-048) |
| 5.2 | Resource summaries (honest about inaccessible content) | ✅ A2: "Summarize with AI" on notes and read files; every key point's quote checked against the text, unmatched points dropped, nothing saved if none match; links/images/scans say why they can't be summarized; stored apart in `ResourceSummary`, labelled AI, marked out of date when the text changes (ADR-043) |
| 5.3 | Topic suggestions (unconfirmed until accepted) | ✅ A4: "Suggest topics with AI" on spaces and courses and "Find matching topics with AI" on Library entries; every suggestion quotes the student's text (checked), duplicates never proposed, results wait as suggestions (links may auto-run with Undo); accepted topics carry the AI label until renamed (ADR-045) |
| 5.4 | Study assistant with retrieval + citations | ✅ A5: "Assistant" page answers questions about the student's own Journal, Library and topics through read-only search tools; only citations to records the tools returned are kept, otherwise "I couldn't find this in your records"; conversations saved and deletable; can propose topic links (ADR-046) |
| 5.5 | `AIAction` proposals + approval UI + executor | ✅ A3: proposals are `SuggestedAction` rows (no `AIAction` table); one Suggestions page for Inbox and AI suggestions with accept, edit, dismiss and batch; the executor runs only add-only kinds through the normal services (ADR-044) |
| 5.6 | Autonomy setting enforced | ✅ A3: only link additions may run without asking ("Auto for low-risk", AI on), listed under "Done by AI" with Undo; everything else waits; enforced in the service and by database checks (ADR-044) |
| 5.7 | Dashboard AI recommendations | ✅ A6, as the owner decided: **Next steps**, computed from the student's own data, not AI. Up to three steps (one urgent deadline, a topic to practise, an open question, a next step from the journal, a goal), each with its reason and a link; an exam soon puts its course's topics first (ADR-047). Replaces the "AI recommendations" placeholder card |

## Phase 6 — Testing and Release
Plan and open questions: [`TESTING_AND_RELEASE.md`](TESTING_AND_RELEASE.md) (proposed 2026-12-16, waiting for the owner's decisions; increments R1–R8 map to the items below). Feature freeze until v1.0 is proposed there.

| # | Item | Increment | Status |
|---|---|---|---|
| 6.1 | Security test pass (authz, IDOR, uploads, AI), security headers, rate limits | R1 | ⬜ |
| 6.2 | Data export (ZIP of JSON + files) and account deletion | R2 | ⬜ |
| 6.3 | Responsive + accessibility audit (keyboard, screen reader, contrast; axe already runs in E2E since 1.15) | R4 | ⬜ |
| 6.4 | Error handling review, logging with redaction, health check | R3 | ⬜ |
| 6.5 | Privacy policy and terms pages | R8 | 🟡 plain-language `/privacy` draft done in O1 (not legal advice; hosting section to fill at R6); terms not started |
| 6.6 | Performance pass (image compression, page speed, query plans) | R5 | ⬜ |
| 6.7 | Deployment (hosting, managed Postgres, S3-compatible file storage, HTTPS, env secrets, backups) | R6 | ⬜ |
| 6.8 | User acceptance testing with a few students, v1.0 | R8 | ⬜ |
| 1.12 | Password reset and email verification (needs an email provider) | R7 | ⬜ |

## Polish backlog (ideas from shared "website checklist" videos)

These came from three social-media lists of common site features. They are ideas, not requirements; only ones that fit a logged-in learning app are kept.

| Idea | Where it fits | Phase |
|---|---|---|
| Custom 404 page, unique page titles, meta descriptions, favicon, robots.txt + sitemap | Site basics | 1 (1.9) |
| Skip-to-content link, alt text, colour contrast, mobile-friendly layout, mobile menu | App shell / a11y | 1 (1.6), audited 6.3 |
| Dark mode toggle | App shell + profile theme | 1 (quick toggle + no-flash done 2026-12-11, ADR-034) |
| Password show/hide toggle, form validation, error and success states | Auth forms, every form | 1 onward |
| Loading states / skeletons, hover states, progress bars | Design system | 1 onward |
| Confirm modals for destructive actions | Deletes, AI approvals | 2 onward |
| Site search | Global search over everything (tasks, courses, inbox); learning records are searchable since H5 | 4 (4.5) partly |
| Copy buttons | Notes/code snippets, AI answers | 4–5 |
| "Updated" dates | Notes, resources, activities | 3–4 |
| Breadcrumbs | Institution → Program → Term → Course | 2 |
| Back-to-top, sticky headers | Long timeline/history pages | 4 |
| Print stylesheet | Notes and history export | 6 |
| Privacy policy + terms pages | Legal | 6 (6.5) |
| Force HTTPS, secrets off the frontend | Deployment + architecture rule | 1 rule, 6.7 |
| Cookie banner | Only if analytics or other non-essential cookies are added; auth cookies are essential and don't need one | 6, conditional |
| Spam protection | Rate limiting on sign-up/sign-in (Better Auth has built-in rate limiting) | 1 |
| Social preview image, landing page call to action | Public landing page | 6 |
| Analytics | Privacy-friendly analytics, opt-in | 6, optional |
| Image compression, page speed checks | Performance pass | 6 (6.6) |
| FAQ section, contact button | Help page | 6, optional |

Not kept (they suit marketing/local-business sites, not this product): maps + directions, local schema, team photo, case studies, real reviews, response-time promise, UTM tracking, thank-you page.

## Technical risks

| Risk | Impact | Mitigation |
|---|---|---|
| **No existing dashboard in the repo** although the brief refers to one | Work may duplicate or diverge from a design the user already has | Asked the user; build dashboard layout so it can adopt an existing design easily |
| Next.js 16 is newer than most tutorials/AI training data (e.g. `proxy.ts` replaces `middleware.ts`) | Wrong patterns, confusing bugs | Read bundled docs in `node_modules/next/dist/docs/` before coding; note gotchas in CLAUDE.md |
| Authorization bugs (IDOR) | Users see others' data | `userId` on every table, `where {id, userId}` pattern, cross-user tests for every service |
| Scope creep: 10 modules is a lot for one developer | Nothing finishes | Strict phase order; each increment small and shippable |
| AI hallucinating learning records or claiming to read inaccessible content | Breaks trust, the core value | Proposals + approval, `origin` fields, citations, explicit "not accessible" handling |
| AI cost and latency | Bills, slow UX | On-request summaries, caching, usage logging, provider abstraction |
| File uploads (malware, size, cost) | Security and storage cost | Size/MIME limits, signed URLs, no public buckets, processing in background |
| Serverless hosting vs background jobs | Processing jobs may time out | Decide job runner at Phase 3 start (ADR) |
| Postgres connection limits on serverless | Errors under load | Use a pooled connection URL from the hosting provider |
| Data loss on account deletion with files in storage | Orphaned private files | Cleanup job keyed by `storageKey`; tested |
| Inbox connectors depend on third-party rules (Telegram bot admin rules, Gmail restricted scopes + annual security assessment, university admin consent for Outlook/Classroom, Moodle site settings) | A connector may not work for some students, or cost money to launch | Forwarding-based connectors first (work for everyone); each connector shows its real status; research and sources in `ACADEMIC_INBOX.md` §4 |
| Reading other people's messages (Telegram groups, shared channels) | Privacy breach, loss of trust | Forwarding and explicit admin opt-in only, bot stays in privacy mode in groups, per-user data (ADR-020) |
| Stored OAuth tokens and bot secrets | Account takeover if leaked | Encrypted at rest (ADR-023), minimum scopes, delete on disconnect |
| Single maintainer learning as they go | Code becomes hard to maintain | Docs + ADRs kept current, small PRs with explanations |
