# Feature Specifications — CoursePilot

> Status: **Planned** unless marked. Specs are written in detail for Phase 1 (next to be built) and at outline level for later phases; each later phase gets its detail filled in before implementation starts.

Common rules for every feature:
- **Auth:** every page under `(app)` and every action requires a session; otherwise redirect to `/sign-in`.
- **Ownership:** all reads/writes filtered by the session user's ID. Unknown or foreign IDs → "Not found".
- **Validation:** Zod on the server; same schema drives form error messages.
- **Errors:** field errors next to the field; other failures in a visible alert. Never show success unless the write committed.
- **Empty states:** every list explains what it will show and links to the action that fills it.

---

## Phase 1 — Done (2026-12-10), except password reset

### F1.1 Sign up (AUTH-1)
- **Inputs:** name (1–100 chars, trimmed), email (valid, lower-cased), password (8–128 chars).
- **Output:** new User + Account + Profile; session cookie; redirect to `/dashboard`.
- **Errors:** invalid fields → per-field messages; email taken → "Could not create an account with these details"; server error → generic alert.
- **Acceptance:**
  - Given valid details, a user is created and lands on the dashboard signed in.
  - Given an email already registered, no second user is created.
  - The password is never stored in plain text (hash only, in `Account.password`).

### F1.2 Sign in / sign out (AUTH-1, AUTH-2)
- **Inputs:** email, password.
- **Errors:** wrong email or password → one generic message.
- **Acceptance:** valid credentials create a session; sign-out removes it and protected pages redirect to `/sign-in`.

### F1.3 Protected app shell
- Sidebar (desktop) / top bar with menu button (mobile): Dashboard, Academic, Tasks, Reminders, Inbox, Fees, Learning Spaces, Library, Journal, Settings. A section that isn't built yet is labelled "Coming soon" — never fake data. "History" is part of the Journal (owner's decision, Phase 4); `/history` redirects to `/journal`.
- Skip-to-content link, visible focus rings, `<main id="main">` landmark.
- **Acceptance:** unauthenticated visit to `/dashboard` redirects to `/sign-in`; keyboard user can reach main content with one Tab + Enter.

### F1.4 Profile and preferences (AUTH-3, AUTH-4)
- **Inputs:** display name (≤100), timezone (valid IANA zone), education level (enum, optional), theme (SYSTEM/LIGHT/DARK), AI autonomy (stored now, used in Phase 5).
- **Acceptance:** saved values persist after reload; invalid timezone rejected on the server; user A cannot read or write user B's profile.

### F1.5 Dashboard (DASH-1 … DASH-5)
- Welcome message with the user's name and today's date in their timezone.
- Two equal sections: **Academic overview** and **Personal learning overview**, with cards for each item in PRD §Dashboard.
- Quick Capture (L6, built): a box near the top saves a link, YouTube video or a line of text straight to the Library and confirms in place with links to the entry and its edit page; the header button jumps to it. Record Learning links to "Coming soon" until Phase 4.
- Personal learning cards (L6, built): Learning Spaces and goals, Goals due soon (overdue or due in 14 days), Saved resources (newest 5), Topics that need review (only topics the student marked). Recent activity (H2, built): the 5 newest journal entries. Recent projects stays an honest empty state (projects deferred until after Phase 5).
- Next steps (A6, built; ADR-047): a card under the header with up to three steps, picked by fixed rules from the student's own records, never by AI. In order, at most one of each: the most urgent deadline (an assignment not submitted, an exam, quiz or project, or a to-do; due within 7 days or overdue by up to 14, oldest overdue first), a topic to practise (from H6 "Needs practice"; a topic of the course with an exam in the next 14 days goes first and the reason says so), the newest open question, the newest unfinished "What's next", and the nearest goal due within 14 days. Each step says why it was picked (dates in the student's time zone) and links to where to act. With nothing to show it says so.
- Each card shows a real empty state until its module exists. No hardcoded sample data.
- **Acceptance:** a brand-new user sees only empty states and correct calls to action; layout works at 360px, 768px and 1280px.

### F1.6 Site basics (polish items pulled into Phase 1 because they are cheap)
- Custom 404 page, global error page, page titles and meta descriptions, favicon, `robots.txt`, sitemap for public pages, theme toggle.

---

## Phase 2 — Academic Hub (outline)
- **Institutions/Programs/Years/Terms:** CRUD; delete blocked if children exist unless the user confirms cascade. Dates: `endDate ≥ startDate`.
- **Courses:** CRUD; status transitions free; credits ≥ 0 with up to 2 decimals.
- **Assignments/Assessments:** CRUD under a course; results user-entered only.
- **Tasks & Calendar:** CRUD tasks; month/week/agenda views aggregating tasks, assignments, assessments; in-app reminders.
- **Acceptance (shared):** cross-user ID tampering returns Not found (tested); deleting a course asks for confirmation and lists what will be removed.

## Phase 2B — Academic Inbox (I1 done; rest outline)
- Full plan: `ACADEMIC_INBOX.md`. **Done** (I1): `/inbox` with For me / Needs review / All / Saved, "Paste an announcement", rules-based extraction with quotes, matching with visible reasons, read/save, corrections.
- **Acceptance (shared):** another user's announcement, attachment or suggestion ID returns Not found (tested); ingesting the same message twice creates one row (tested); no suggestion changes a record before approval (tested); a deadline change keeps the previous value; uncertain items land in Needs review, never deleted.

## Phase 3 — Learning Hub (outline)
- **Learning Spaces, Goals, Topics:** CRUD (spaces + goals built in L1: `/learn`, `/learn/new`, `/learn/[id]`, archive/restore, goals open/done/dropped with optional target date; a second space with the same name, in any case, is refused; topics built in L2: Topic → Subtopic on the space page, rename, delete with subtopics, understanding set with an explicit Set button; L3: spaces link to courses, course pages show linked spaces and their own topic outline); topic names unique per parent; understanding status changes only by user or approved AI action.
- **Library:** (L4 built: `/library` with type filter and title/author/site search, `/library/new` (pre-ticks a space or course when opened from its page), entry page with links to spaces, courses and topics. L5 built: "Upload a file" (PDF, Word, PNG, JPEG, WebP, TXT, Markdown, ≤ 20 MB, type checked from the bytes), text read in the background without AI with a visible status and Try again, image preview, download, rename; search also matches file names; "Save to Library" on Inbox files. H4 built: notes are Markdown (up to 50,000 characters) with Write/Preview tabs, rendered without raw HTML or outside images (ADR-040); "Write a note" on a journal entry; an entry's page lists the journal entries that used it) file upload (max size configurable, allowed MIME list), URL capture with validation, manual entries; processing status visible; metadata editable.
- **Errors:** oversized/unsupported file → clear message before upload; storage failure → resource not created.

## Phase 4 — Learning History (outline)
- **Journal:** (H1 built: `/journal` newest first, 20 per page; `/journal/new` with type, title, date (default today in the student's zone, never in the future), optional time and duration, optional course and space, reflection (learned, practiced, confused by, next), any number of topics and Library entries, optional understanding level per ticked topic (logged), optional evidence upload saved to the Library first; entry page, edit, delete. "Record learning" on the dashboard, course pages, space pages and each topic fills in that context.) Edit history of entries is not kept.
- **Notes:** Markdown editor with preview; links to topics/resources/activities.
- **Timeline** (H2 built): `/journal` groups entries by day in the student's zone ("Today", "Yesterday", then the date), 20 per page with keyset paging on `(occurredAt, id)`. Filters (what you did, course, space, topic, from/to dates, both ends included) combine with AND and live in the URL; a course or space also matches entries linked through its topics, a topic also matches its subtopics; malformed values are ignored. Course and space pages show their 5 newest entries with "See all" (the same filter).
- **Open questions** (H6 built): an entry with "What confused me" is an open question until the student marks it resolved, optionally writing what they found out; it can be reopened (the answer is cleared). Journal → Questions lists open (newest first) and resolved (most recently resolved first) questions; the entry page shows the same status and buttons. Removing "What confused me" from an entry removes its resolution.
- **Needs practice** (H6 built): on Journal → Topics, topics the student marked Needs review, and topics that have been Studying for 14 days or more with no Practiced entry about them in the last 14 days. Archived spaces and dropped courses are left out. Each shows the last Practiced date and a "Record practice" shortcut (new entry with Practiced and the topic ticked). Only the student's own records are used; no level is ever changed for them.
- **Continue** (H6 built): "Continue" on an entry opens Record learning with the same course, space, topics and Library entries ticked and its next steps and Library entries shown; the new entry stores `continuesId`, and both entries link to each other. The dashboard's "Continue learning" lists up to 3 entries with "What's next" that haven't been continued yet.
- **Topic history** (H3 built): `/journal/topics` (grouped by space and course, archived spaces and dropped courses labelled, entry count and last entry date per topic) and `/journal/topics/[id]` (understanding log oldest first with the entry each change came from, up to 50 newest entries about the topic or its subtopics with "See all" to the filtered timeline, "What confused you" from those entries, subtopics, Library entries linked to the topic or its subtopics first, then ones only used in its entries).
- **Search** (H5 built): Journal → Search searches journal entries (title, description, the four reflection fields), Library entries (title, author, site, note or description, text read from files) and topic names. Every word must appear, each as the start of a word, in any language (Amharic tested, including words joined by ፡ and ended by ።). Results are grouped (entries, Library, topics), ranked, and show which field matched with the word marked. The timeline filters narrow entries; while they are on, Library entries and topics are hidden and the page says so. Up to 30 results per group.
- **Unresolved questions:** activities with `confusedBy` and no `questionResolvedAt`.

## Phase 5 — AI Foundation (outline)
Plan: `AI_FOUNDATION.md`.
- **AI settings (A1 built):** Settings → AI shows whether AI is set up on the server, Off (default) or On; the disclosure of what is sent and to whom comes before the switch. "Check AI" sends one tiny request. "Your AI use" shows today's requests against the daily limit, this month's requests, tokens and estimated cost, and the last 10 requests (feature, result, model, tokens, cost; never content). Every AI request is refused before sending when AI isn't configured, the student has it off, today's limit is reached, or the month's app-wide budget would be passed, each with one plain message.
- **Summaries (A2 built):** "Summarize with AI" on a Library note or an uploaded file whose text was read. Every key point quotes the text; points whose quote isn't in the text are dropped and counted, and if none is left nothing is saved. Links, videos, books, images, scans, files still being read and texts under 200 characters are never sent and say why. The summary is labelled AI with model and date, says "first part only" for files cut at 20,000 characters and "out of date" after the text changes, and can be regenerated or deleted. It never changes understanding.
- **Topic suggestions (A4 built):** "Suggest topics with AI" on a Learning Space or course reads the notes and read files linked to it and proposes up to 6 missing topics; "Find matching topics with AI" on a Library entry proposes up to 5 of the student's topics it is about. Each comes with a reason and a quote from the student's text (checked; unmatched ones are dropped and counted) and waits on the page and on the Suggestions page; a topic is never proposed twice or when it already exists. Accepted topics are `origin = AI` with the AI label until renamed.
- **Ask my history (A5 built):** an "Assistant" page where the student asks about their own Journal, Library and topics, in any language. The AI searches with read-only tools that only see the student's records, answers in a few sentences, and links every source; citations to anything its searches didn't return are removed, and with none left the answer is "I couldn't find this in your records." Follow-up questions keep the last few turns as context. Conversations are kept until deleted. It can propose linking an entry to a topic, which the student adds or dismisses in the chat. Each search round counts as one AI request toward the limits.
- **Assistant:** retrieval over user's own records; each answer includes citations.
- **Suggestions and autonomy (A3 built):** one Suggestions page (nav item with the number waiting) lists everything proposed, from Inbox rules and AI. Each can be accepted, changed first (a topic's name; an Inbox suggestion's whole form) or dismissed, one by one or selected together (Inbox ones are never batch-accepted). Accepting runs the normal services. AI can only propose adding a topic or a link. With "Auto for low-risk" and AI on, only link additions happen on their own; they are listed under "Done by AI" for 30 days with Undo, which removes just that link. Every row stays as a record of what was proposed and decided.
- **Acceptance:** an AI action cannot modify data before approval (tested); AI cannot create AssessmentResult (tested).

## Phase 6 — Release (outline)
- Data export (JSON), account deletion, security tests, responsive QA, error-handling review, privacy policy and terms pages, cookie notice only if non-essential cookies are introduced (auth cookies are essential), deployment.
