# Onboarding, Academic Records and Fees — Audit and Plan

> **Status: Proposed 2026-12-11, waiting for the owner's approval.** Nothing in this document is built yet unless a row says "exists today". When it is approved, its items move into `DEVELOPMENT_ROADMAP.md` (section "Phase 2C") and are built one small PR at a time.
>
> _Audited against `develop` @ `af59d70` (after PR #12). PR #13 (Google Classroom, ADR-027) was open at the time; this plan reserves **ADR-028 to ADR-032** and keeps its proposed ADRs in this file until they are accepted, so the two PRs don't fight over `ARCHITECTURE_DECISIONS.md`._

## 1. What this plan adds, in one paragraph

A student should understand CoursePilot before signing up, and once inside, be able to describe their studies (university, program, cohort, term, courses) in a few minutes, or skip it and fill it in later. CoursePilot then uses that profile to sort Academic Inbox announcements, and keeps an honest history when courses are added or dropped. A separate, private ledger lets the student keep track of tuition and fees. AI can help fill in the forms later, but only by copying what the student gave it, never by guessing.

## 2. Audit: what already exists

| Requirement | What exists today (develop) | Gap |
|---|---|---|
| **1. Intro before registration** | Landing page `src/app/(marketing)/page.tsx`: one headline, three "pillars", sign-up button, "early development" note. Sign-up asks only name, email, password; no forced onboarding (the dashboard shows empty states). | No feature list, no "how the AI works", no "what we collect and why", no privacy page (roadmap 6.5). |
| **2. Institution** | `Institution` (per student: `name`, `shortName?`, `country?`, `website?`, `verified` always false; ADR-016) at `/academic/studies`. Principle 6 already forbids showing a user-entered institution as verified. | No search, no directory to pick from, no logo, no file storage for uploads (roadmap 3.5). |
| **3. Academic info** | `Program` (`faculty?`, `department?`, `yearOfStudy?`, `status`), `AcademicYear`, `Term` (optional `academicYearId`), `Course` (`title`, `code?`, `credits?`, `status`, optional `termId`). All entered on separate pages. `Profile.onboardedAt` exists but nothing uses it. | No **batch/cohort** field. No guided setup: a new student has to find four different forms. No "paste my course list". No AI service (Phase 5 not started, no API key). |
| **4. Course registration** | Courses can be created, edited, deleted. `CourseStatus` already has `PLANNED`/`ACTIVE`/`COMPLETED`/`DROPPED`. Assignments, exams and tasks keep their course link. | No record of **when** a course was added or dropped, or what changed. "Dropped" is only a status with no date. Deleting a course deletes its assignments. No "course history" view by term. |
| **5. Fees** | Nothing. | Everything: new module. |
| **6. Inbox categorization** | `src/lib/inbox/extract.ts` finds course codes, audience ("Computer Science students"), year of study, dates and a category guess (fees fall under `ADMINISTRATIVE`). `match.ts` compares them with `getAcademicProfile()` (active programs + active courses) and gives reasons; unclear → Needs review. | Doesn't use **institution, faculty, cohort or term**. Matching runs only when an announcement arrives: changing the profile or dropping a course **doesn't re-sort old announcements** (known limit in `ACADEMIC_INBOX.md`). A dropped course is simply ignored rather than given as a reason. |
| **7. Design** | shadcn/ui tokens, calm layout, WCAG 2.2 AA with axe in E2E (`ACCESSIBILITY.md`). | Nothing missing; new pages follow the same rules and get axe tests. |

**Summary:** the data model is about 80% there. The real gaps are: a guided, skippable setup; course history; cohort and term in matching (plus re-sorting); a fee ledger; and file storage for logos and receipts.

## 3. Proposed scope: MVP vs later

Ordered so that each item only depends on items above it. IDs are used in the roadmap.

| # | Item | MVP? | Depends on | Size |
|---|---|---|---|---|
| **O1** | Landing page explains features (with honest Available / Coming soon labels from `navigation.ts`), how AI works today, and what data is collected; new `/privacy` page in plain language; one line under the sign-up form | MVP | — | S |
| **O2** | Academic profile fields: `Program.cohort`, "current term" worked out from term dates, `getAcademicProfile` returns institution, faculty, department, cohort, current term(s) | MVP | — | S |
| **O3** | Course registration history: `CourseChange` log, "Drop course" (with date) instead of only a status, "Re-add", term-by-term course history page, dropped courses hidden from upcoming lists (not deleted) | MVP | — | M |
| **O4** | Inbox uses the full profile: new facts (institution, faculty, cohort/batch, semester/term), dropped-course reasons, and **re-sorting** of recent announcements whenever the profile or courses change (never overriding the student's own corrections) | MVP | O2, O3 | M |
| **O5** | Guided setup: a "Set up your studies" card on the dashboard and a 4-step `/setup` page (institution → program → term → courses); every step optional, saved as you go, resumable | MVP | O2 | M |
| **O6** | Institution search: the student's own institutions plus a small read-only directory; pick one or type a new one (stays "Added by you") | MVP | O5 | S–M |
| **O7** | "Paste your course list": rules parser finds course codes and titles in pasted text (registration slip, portal page), shows an editable table with the line each row came from; nothing saved until the student confirms | MVP | O5 | S |
| **O8** | Fee ledger: fees and payments per term, computed balance, due dates on the calendar and deadlines page, optional reminders, payment references as text | After MVP core (**owner decides**) | O2 (terms) | M |
| **O9** | File storage (= roadmap 3.5) then: institution logo upload and receipt files on payments | Later | 3.5 | M |
| **O10** | AI-assisted setup: same review table as O7 but filled by AI from text, a PDF or a photo; every value must quote its source | Later | 5.1 `AIService`, an AI API key, O7, (O9 for files) | M |
| **O11** | Inbox suggests a fee entry from a fee announcement ("Tuition due 15 Feb") using `SuggestedAction` | Later | O8, I4 | S |

**Why this order:** O1–O4 make what already exists clearer and more correct, with no new infrastructure. O5–O7 make setup fast without AI. Fees are a new module that touches nothing else, so it can slot in whenever the owner wants it. Logos, receipts and AI wait for file storage and the AI service, which Phase 3 and Phase 5 build anyway.

```mermaid
flowchart LR
  O1[O1 Intro + privacy]
  O2[O2 Cohort + current term] --> O4[O4 Inbox uses full profile + re-sort]
  O3[O3 Course history + drop] --> O4
  O2 --> O5[O5 Guided setup]
  O5 --> O6[O6 Institution search]
  O5 --> O7[O7 Paste course list]
  O2 --> O8[O8 Fee ledger]
  S35[3.5 File storage] --> O9[O9 Logos + receipt files]
  O8 --> O9
  A51[5.1 AIService + key] --> O10[O10 AI-assisted setup]
  O7 --> O10
  O8 --> O11[O11 Fee suggestions from Inbox]
```

## 4. Feature design

### 4.1 Before registration (O1)

- **Landing page** gets four short sections below the existing hero, each a heading and two or three sentences, no stock illustrations:
  1. *What CoursePilot does* (existing pillars).
  2. *Features*: a list built from `src/lib/navigation.ts`, so each item shows **Available** or **Coming soon** from the same source the app uses. It can't claim a feature that doesn't exist.
  3. *How the AI works*: today CoursePilot uses plain rules (Inbox sorting and suggestions); an AI assistant is planned; when it comes, it only proposes and you approve, it labels what it wrote, and it never invents grades or records.
  4. *What we collect and why*: a small table (account: name, email, password hash, to sign you in; your study data: what you type, only to organize it for you; connected sources: only what you authorize, encrypted; no ads, no selling, export and delete coming in 6.2). Link to `/privacy`.
- **`/privacy`** page (pulls roadmap 6.5 forward as a first draft): same facts in more detail. Marked as a draft written by the developer, not legal advice. It must stay true to the code; any new data field updates it in the same PR.
- **Sign-up form**: one line under the button, "We store your name, email and what you add. [What we collect](/privacy)."
- **No forced onboarding**: sign-up still lands on the dashboard.

### 4.2 Institution identification (O6, O9)

- The institution step shows one search box. Results come from two places, labelled: **Your institutions** (rows the student already entered) and **Directory** (read-only list). Picking a directory entry creates the student's own `Institution` row copied from it, with `directoryId` set. Typing a name that isn't found offers "Add *name* as a new institution".
- Every institution is still the student's own row (ADR-007, ADR-016). Nothing a student types is visible to other students. `verified` stays false; the UI shows "From directory" or "Added by you", never "verified" or "official partner".
- **Directory source is an owner decision** (see §7). Facts checked 2026-12-11: the widely used Hipo `university-domains-list` on GitHub has 10,278 universities (30 in Ethiopia) with names, countries and domains, but no license file in the repository, so bundling it isn't clearly allowed. Recommended: start with a small directory we write ourselves (names, short names, country, website) for the universities the owner and first testers use, and grow it on request.
- **Logo** (O9, needs file storage): shown only if the student uploads one. PNG, JPEG or WebP, ≤ 1 MB, re-encoded on the server, stored privately; SVG is refused because it can carry scripts. Without a logo, a neutral monogram (first letters of the short name) is shown. CoursePilot does not fetch logos from the web: that leaks which university the student attends to a third party and university logos are trademarks.

### 4.3 Guided academic setup (O5, O7, O10)

- After sign-up the dashboard shows a dismissible card, **"Set up your studies"**, with a checklist worked out from real data (Institution ✓, Program, Current term, Courses: 3 added). Not stored flags, so it can never say something is done when it isn't. "Hide this" sets `Profile.onboardedAt` (the existing, unused column).
- **`/setup`** has four steps on one page with a step indicator. Each step saves when the student presses Continue, and has **Skip for now**. Leaving halfway keeps everything saved; the card resumes at the first empty step.
  1. **Institution**: search (O6) or type.
  2. **Program**: program name, faculty, department, current year of study, batch/cohort. All except the name optional.
  3. **Current term**: name ("Semester I"), type, start and end dates; optional academic year label.
  4. **Courses**: rows of code + title (+ credits), or **Paste your course list** (O7).
- **Paste your course list (O7, rules, no AI):** the student pastes text copied from their registration slip or portal. A parser reuses `normalizeCourseCode` from the Inbox extractor to find lines with a course code, and takes the rest of the line as the title. The result is an editable table; each row shows the original line it came from. Lines it couldn't read are listed as "Not recognised" rather than dropped. Nothing is saved until **Add these courses**. Duplicates of existing courses (same code in the same term) are flagged.
- **AI-assisted setup (O10, later):** the same review table, filled by an AI model from pasted text, a PDF or a photo. Rules for the model: return a value only with the exact quote it came from, otherwise leave it empty. The server then **checks each quote really appears in the input** and drops any value that fails, so the AI cannot invent a course or a year. Needs the AI service (5.1), a paid API key, and file storage for uploads.
- Everything stays editable afterwards on the existing `/academic/studies` and course pages.

### 4.4 Course registration management (O3)

- **Add course**: as today, plus an "Added on" date (defaults to today; can be set to the registration date).
- **Drop course**: a new action on the course page. Asks for the drop date and an optional note, and lists what is attached: "2 open assignments, 1 exam, 3 reminders will stay in your records but leave your upcoming lists. Their reminders will be dismissed." The course gets status `DROPPED`; nothing is deleted.
- **Re-add**: puts a dropped course back to Active, with a date.
- **Edit details**: title, code, credits, term as today; code and title changes are logged because they change Inbox matching.
- **Delete** stays available but is described as "Remove completely, including its assignments, exams and history. Use Drop to keep the record." with a confirmation.
- **Course history** page (`/academic/courses/history`): courses grouped by term, newest first, each with its status and a timeline of its changes ("Added 2 Sep · Code changed CS201 → CS2011 on 10 Sep · Dropped 3 Oct").
- **Effects of dropping, without deleting history:**
  - Dashboard, deadlines, calendar and reminders hide open items of dropped courses by default, with a "Show items from dropped courses" toggle. Submitted work and results stay visible on the course page.
  - Academic Inbox: the course leaves the active profile, so new announcements for it say "Mentions CS201, a course you dropped on 3 Oct" and go to Not for you (the student can still move them); existing links to old announcements stay.
  - Future learning records (Phase 4) keep their course link; the course shows a "Dropped" label.

### 4.5 Tuition and fee tracking (O8, O9, O11)

A private ledger. It never talks to the university.

- **Fees**: label ("Tuition, Semester I"), kind (tuition, registration, exam, library, accommodation, other), amount and currency, optional term or academic year, optional due date, notes.
- **Payments** on a fee: amount, date, kind (payment, discount/scholarship, refund), method (free text: bank transfer, Telebirr, cash...), reference number, note. Receipt files come with O9.
- **Balance** is always calculated, never stored: amount − payments − discounts + refunds. Status: Paid, Partly paid, Unpaid, Overdue (due date passed and balance > 0), In credit (paid more than owed). Same approach as "grade so far" (ADR-014).
- **Currency**: each fee has one ISO currency code; no conversion. Totals are shown per currency. The form remembers the last currency used rather than guessing one.
- **Deadlines**: fee due dates appear on the calendar and the deadlines page, and can have reminders (the `Reminder` table gets a fourth target, `feeItemId`).
- **Wording rules:** the page header says "Your own record of fees and payments. CoursePilot doesn't check payments with your university." Never "verified", "confirmed" or "cleared"; a status describes what the student recorded ("Paid in full by your records").
- **Privacy:** fee data is excluded from any future AI context unless the student asks about fees directly, and is included in export and account deletion like everything else.
- **O11 (later):** an Inbox announcement about fees with a full stated date can suggest "Add fee: Tuition due 15 Feb", which the student edits and confirms (same flow as ADR-025).

### 4.6 Automatic academic categorization (O4)

**New facts the extractor looks for** (rules, each with the quote it came from):

| Fact | Examples it recognises | Compared with |
|---|---|---|
| `INSTITUTION` | the student's institution name or short name ("AAU", "Addis Ababa University") | student's institutions (name + short name) |
| `FACULTY` | "College of Natural Sciences", "Faculty of Technology", "School of ..." | `Program.faculty` (department already handled as `AUDIENCE`) |
| `COHORT` | "2023 batch", "Batch 14", "2016 E.C. entry", "Section B" | `Program.cohort` |
| `TERM` | "Semester II", "second semester", "Fall 2026" | current term name(s) |

**Matching rules** (added to the existing ones in `match.ts`):

- A course code of a **dropped** course → reason "Mentions CS201, which you dropped on 3 Oct" → Not for you, unless another signal says it's for you.
- **Cohort**: if the announcement and the student's cohort use the same pattern (both "Batch NN", both a year) and differ → Not for you; if they match → For me reason; if the formats differ (e.g. Ethiopian-calendar year vs Gregorian year) → Needs review with the reason. CoursePilot never converts between calendars silently.
- **Institution, faculty, term**: a match adds a "For me" reason; a mismatch adds a reason and moves the item to **Needs review**, never straight to Not for you, because these names are written in many ways.
- When the student's profile lacks the field, the reason says what to add ("Add your batch in Studies so CoursePilot can check").

**Re-sorting:** after any change to programs, terms or courses, CoursePilot re-runs matching on announcements from the last 120 days. It only changes rows the system decided (`relevanceSetBy = SYSTEM`, course links with `setBy = SYSTEM`); anything the student corrected stays as they set it. It runs after the save returns (Next `after()`), and the Inbox shows "4 announcements were re-sorted after your course change" once.

## 5. Data model changes

All tables keep `userId` and `where: { id, userId }` (ADR-007). Dates without times are `DATE`; money is `DECIMAL(12,2)`.

### Extended

| Table | Change | Why |
|---|---|---|
| `Institution` | `directoryId?` → `InstitutionDirectoryEntry` (SET NULL), `logoResourceId?` (O9) | Know it came from the directory; optional logo |
| `Program` | `cohort String?` (free text, e.g. "2023 batch", "Section B") | Requirement 3 and Inbox matching |
| `Course` | no new columns; history goes in `CourseChange` | Keep the current state simple |
| `Reminder` | `feeItemId?` + CHECK constraint updated to "exactly one of four" (O8) | Fee deadlines |
| `FactName` enum | `INSTITUTION`, `FACULTY`, `COHORT`, `TERM` | New Inbox facts |
| `Profile.onboardedAt` | Start using it: set when the student hides the setup card | Already exists, unused |

### New

| Table | Fields | Why it is needed |
|---|---|---|
| **InstitutionDirectoryEntry** (O6) | `id`, `name`, `shortName?`, `country`, `website?`, `domains String[]`, `source`, `createdAt` | Read-only, **not per user** (the only shared table; it holds public facts, no student data). Seeded by a migration/script. |
| **CourseChange** (O3) | `id`, `userId`, `courseId` (CASCADE), `kind` (`ADDED`/`DROPPED`/`READDED`/`COMPLETED`/`STATUS_CHANGED`/`DETAILS_CHANGED`), `effectiveOn DATE` (when it happened at university), `fromStatus?`, `toStatus?`, `details Json?` (changed fields, old → new), `note?`, `createdAt` (when it was recorded) | Append-only history of adds, drops and edits. The migration back-fills one `ADDED` row per existing course from its `createdAt`. |
| **FeeItem** (O8) | `id`, `userId`, `termId?` / `academicYearId?` (SET NULL), `label`, `kind` (`TUITION`/`REGISTRATION`/`EXAM`/`LIBRARY`/`ACCOMMODATION`/`OTHER`), `amount DECIMAL(12,2)`, `currency CHAR(3)`, `dueDate DATE?`, `note?` | What is owed |
| **FeePayment** (O8) | `id`, `userId`, `feeItemId` (CASCADE), `kind` (`PAYMENT`/`DISCOUNT`/`REFUND`), `amount DECIMAL(12,2)` (> 0, CHECK), `paidOn DATE`, `method?`, `reference?`, `note?`, `receiptResourceId?` (O9) | Payment history; balance is derived |

Not added on purpose: a stored balance or fee status (derived, ADR-014 style); a separate "Registration" table between Term and Course (a course already belongs to one term, and retaking a course in a later term is a new course row); a "verified" flag on fees.

## 6. Proposed architecture decisions

These move into `ARCHITECTURE_DECISIONS.md` as each item is built. ADR-027 is used by PR #13.

- **ADR-028 Setup is optional and computed from data.** No onboarding wall; the setup card's checklist is derived from real rows, `Profile.onboardedAt` only records "hide the card". *Why:* students must reach the app immediately, and a checklist can't drift from the truth if it isn't stored.
- **ADR-029 Course history is an append-only `CourseChange` log; dropping is not deleting.** *Alternatives:* `addedOn`/`droppedOn` columns on `Course` (loses re-adds and code changes); soft delete (hides data the student wants to see). *Why:* the requirement is a history; a log answers "when" and "what changed" and keeps Inbox and learning links intact.
- **ADR-030 Institution directory is a shared, read-only table of public facts; a student's institution stays their own row.** *Why:* search needs a shared list, but student-typed data must never become visible to others or look official.
- **ADR-031 Fee ledger is personal record-keeping with derived balances.** One currency per fee, no conversion, no verification claims, excluded from AI context by default.
- **ADR-032 Inbox re-sorts system decisions when the profile changes, never the student's corrections.** Window 120 days, run after the response; new facts institution/faculty/cohort/term only move items to Needs review on mismatch, except cohort with matching patterns.

## 7. Decisions for the owner

1. **MVP order**: O1 → O2 → O3 → O4 → O5 → O6 → O7, each as its own `feature/<name>` branch and PR into `develop`. Approve, or reorder.
2. **Fee ledger timing**: (a) right after O7, before Phase 3; (b) after Phase 3 when receipt files can be attached; (c) later still. Recommended (a): it's self-contained and useful now; receipts can be added later.
3. **Institution directory source**: (a) a small list we write ourselves, starting with the universities you and your first testers attend (recommended); (b) bundle the Hipo list (10,278 entries, but no license file, so not clearly allowed); (c) no directory, search only your own entries.
4. **Drop vs delete**: dropping keeps everything and hides open items from upcoming lists; delete stays but is clearly labelled. Approve?
5. **AI-assisted setup** waits for the AI service and a paid API key (same decision as Inbox I5); until then the rules-based "paste your course list" covers the common case. Approve?
6. **Re-sorting the Inbox** automatically after profile changes, keeping your own corrections. Approve?

## 8. Limits to be honest about

- The rules parser only reads course codes it recognises (letters + digits, e.g. `CS201`, `CoSc 2011`); unusual formats will show up as "Not recognised" for manual entry.
- Cohort matching across calendar systems (Ethiopian E.C. vs Gregorian) goes to Needs review rather than guessing.
- Until file storage exists, there are no logos or receipt files, only payment reference numbers.
- The directory will be small at first; anyone not in it types their institution, which works exactly as it does today.
- Fees are what the student records. CoursePilot can't know whether the university received a payment.
