# Onboarding, Academic Records and Fees — Audit and Plan

> **Status: Approved 2026-12-11 with the owner's decisions in §7.** Nothing is built yet. `DEVELOPMENT_ROADMAP.md` (section "Phase 2C") is the status list; items are built one small PR at a time, in order. Any change to the order is explained to the owner before it is made.
>
> _Audited against `develop` @ `af59d70` (after PR #12). Decisions recorded as ADR-028 to ADR-033 in `ARCHITECTURE_DECISIONS.md`._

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

## 3. Scope and order (approved)

Ordered so that each item only depends on items above it. IDs are used in the roadmap.

| # | Item | When | Depends on | Size |
|---|---|---|---|---|
| **O1** | Landing page explains features (with honest Available / Coming soon labels from `navigation.ts`), how AI works today, and what data is collected; new `/privacy` page in plain language; one line under the sign-up form | MVP | — | S |
| **O2** | Academic profile fields: `Program.cohort`, "current term" worked out from term dates, `getAcademicProfile` returns institution, faculty, department, academic year, cohort, current term(s) | MVP | — | S |
| **O3** | Course registration history: `CourseChange` log, "Drop course" (with date), "Re-add", term-by-term course history page, dropped courses hidden from upcoming lists (not deleted); Delete needs a typed confirmation | MVP | — | M |
| **O4** | Inbox uses the full profile: new facts (institution, faculty, cohort/batch, semester/term), dropped-course reasons, and **automatic recalculation** whenever institution, program, academic year, term or courses change, with a logged, explained change per announcement | MVP | O2, O3 | M |
| **O5** | Guided manual setup: a "Set up your studies" card on the dashboard and a 4-step `/setup` page (institution → program → term → courses); every step optional, saved as you go, resumable | MVP | O2 | M |
| **O6** | Institution search: the student's own institutions plus a small, hand-curated, read-only directory that can grow; pick one or type a new one (stays "Added by you") | MVP | O5 | S–M |
| **O7** | "Paste your course list": rules parser finds course codes and titles in pasted text, shows an editable table with the line each row came from; nothing saved until the student confirms | MVP | O5 | S |
| **O8a** | Fee ledger: fees and payments, payment dates, payment history, computed outstanding balances, due dates on the calendar and deadlines page, optional reminders, payment references as text. No payment gateway | Right after O7 | O2 (terms) | M |
| **O8b** | Private file storage (first slice of roadmap 3.5) + receipt attachments on payments | Right after O8a (owner chose this, §7) | O8a | M |
| **O9** | Institution logo upload (reuses O8b storage) | Later | O8b, O6 | S |
| **O10** | AI-assisted setup: same review table as O7 but filled by AI from text, a PDF or a photo; every value must quote its source | Later | 5.1 `AIService`, an AI API key, O7, O8b for files | M |
| **O11** | Inbox suggests a fee entry from a fee announcement ("Tuition due 15 Feb") using `SuggestedAction` | Later | O8a, I4 | S |

**Why this order:** O1–O4 make what already exists clearer and more correct, with no new infrastructure. O5–O7 make setup fast without AI. Fees come right after, as the owner asked. **One dependency change:** receipt attachments need file storage, which doesn't exist yet (it was planned for Phase 3, item 3.5). The owner chose to build the ledger first (O8a) and then a small private storage layer with receipts (O8b), so the upload security work gets its own small PR; logos and the Library reuse that storage later.

```mermaid
flowchart LR
  O1[O1 Intro + privacy]
  O2[O2 Cohort + current term] --> O4[O4 Inbox full profile + recalculation]
  O3[O3 Course history + drop] --> O4
  O2 --> O5[O5 Guided manual setup]
  O5 --> O6[O6 Institution search]
  O5 --> O7[O7 Paste course list]
  O7 --> O8a[O8a Fee ledger]
  O8a --> O8b[O8b File storage + receipts]
  O8b --> O9[O9 Logos]
  A51[5.1 AIService + key] --> O10[O10 AI-assisted setup]
  O7 --> O10
  O8a --> O11[O11 Fee suggestions from Inbox]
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
- **Directory source (decided):** a small list curated by hand (names, short names, country, website), starting with the universities the owner and first testers use. It lives in one reviewed data file (`prisma/data/institutions.ts`) and an idempotent seed script upserts it by a stable `slug`, so adding a university is a one-line PR and never touches students' rows. Each entry records its `source` (who added it and from where, e.g. the university's own website). The Hipo `university-domains-list` on GitHub (10,278 entries, checked 2026-12-11) has no license file, so it is **not** reused unless a license is verified.
- Manual creation always works: any student can type an institution that isn't in the directory.
- **As built (O6):** the search box is on the setup institution step and in Academic → Your studies. The starter list has 10 Ethiopian public universities (AAU, AASTU, ASTU, BDU, UoG, MU, JU, Hawassa, Haramaya, AMU) with names, short names and a few former names or spellings; websites are left empty until checked. To add one, edit `prisma/data/institutions.ts` and run `npm run db:seed`.
- **Logo** (O9, needs the O8b file storage): shown only if the student uploads one. PNG, JPEG or WebP, ≤ 1 MB, re-encoded on the server, stored privately; SVG is refused because it can carry scripts. Without a logo, a neutral monogram (first letters of the short name) is shown. CoursePilot does not fetch logos from the web: that leaks which university the student attends to a third party and university logos are trademarks.

### 4.3 Guided academic setup (O5, O7, O10)

- After sign-up the dashboard shows a dismissible card, **"Set up your studies"**, with a checklist worked out from real data (Institution ✓, Program, Current term, Courses: 3 added). Not stored flags, so it can never say something is done when it isn't. "Hide this" sets `Profile.onboardedAt` (the existing, unused column).
- **`/setup`** has four steps on one page with a step indicator. Each step saves when the student presses Continue, and has **Skip for now**. Leaving halfway keeps everything saved; the card resumes at the first empty step.
  1. **Institution**: search (O6) or type.
  2. **Program**: program name, faculty, department, current year of study, batch/cohort. All except the name optional.
  3. **Current term**: name ("Semester I"), type, start and end dates; optional academic year label.
  4. **Courses**: rows of code + title (+ credits), or **Paste your course list** (O7).
- **Paste your course list (O7, rules, no AI):** the student pastes text copied from their registration slip or portal. A parser reuses `normalizeCourseCode` from the Inbox extractor to find lines with a course code, and takes the rest of the line as the title. The result is an editable table; each row shows the original line it came from. Lines it couldn't read are listed as "Not recognised" rather than dropped. Nothing is saved until **Add these courses**. Duplicates of existing courses (same code in the same term) are flagged.
- **Built so AI can plug in later without being required (decided):** the review table takes a list of *draft rows*, each with a value and the source text it came from. In O7 the drafts come from `parseCourseList(text)` (rules). In O10 an AI source produces the same shape. Saving always goes through the normal course and studies services, so validation and ownership checks are identical. Registration, `/setup` and every academic form work without the AI service: no AI call is ever on the path of sign-up or basic profile editing, and if AI is turned off or fails, the student sees the manual form.
- **As built (O7):** draft rows are `DraftCourse { code, title, credits, source, line }`. A code without a title gives an empty title the student must fill in (never guessed); "3 5" at the end of a line (credit hours and ECTS) leaves credits empty. Duplicates are codes of the student's courses that aren't dropped, in any term (simpler than "same term" and safer, since a slip rarely repeats a course across terms); they come unticked, not hidden. The pasted text is not stored. Also reachable only from setup for now.
- **AI-assisted setup (O10, later):** the same review table, filled by an AI model from pasted text, a PDF or a photo. Rules for the model: return a value only with the exact quote it came from, otherwise leave it empty. The server then **checks each quote really appears in the input** and drops any value that fails, so the AI cannot invent a course or a year. Needs the AI service (5.1), a paid API key, and file storage for uploads.
- Everything stays editable afterwards on the existing `/academic/studies` and course pages.
- **As built (O5):** the four steps are links in a step indicator showing each step's live status, so a student can jump to any step. The term step uses the normal term form (an academic year can be chosen if one exists; the "academic year label" shortcut was left out to avoid a second way of creating years). Courses are added one at a time with a short form (title, code, credits, term; current term preselected); "Paste your course list" is O7. After the last step a summary says what is still empty. "Hide this" hides the card for good; setup stays linked from Academic → Your studies.

### 4.4 Course registration management (O3)

- **Add course**: as today, plus an "Added on" date (defaults to today; can be set to the registration date).
- **Drop course** (decided: drop = no longer enrolled, history kept): a new action on the course page. Asks for the drop date and an optional note, and lists what is attached: "2 open assignments, 1 exam, 3 reminders will stay in your records but leave your upcoming lists. Their reminders will be dismissed." The course gets status `DROPPED`; nothing is deleted: submitted and completed work, results, notes, learning activities and Inbox links all stay.
- **Re-add**: puts a dropped course back to Active, with a date.
- **Edit details**: title, code, credits, term as today; code and title changes are logged because they change Inbox matching.
- **Delete** means permanent removal. It sits apart from Drop (a separate "Danger zone" on the course page), lists exactly what will be removed (the course, its assignments, exams, results, reminders and change history), and only proceeds after the student **types the course name** to confirm. Journal entries and notes (Phase 4) linked to it are kept and just lose the link (SET NULL), because they are the student's learning record, not part of the course.
- **Course history** page (`/academic/courses/history`): courses grouped by term, newest first, each with its status and a timeline of its changes ("Added 2 Sep · Code changed CS201 → CS2011 on 10 Sep · Dropped 3 Oct").
- **Effects of dropping, without deleting history:**
  - Dashboard, deadlines and calendar hide open items of dropped courses, and their pending reminders are dismissed. Everything stays on the course page (and tasks on the Tasks page), which is where to find them; a "show dropped" toggle was left out to keep the lists simple.
  - Academic Inbox: the course leaves the active profile, so new announcements for it say "Mentions CS201, a course you dropped on 3 Oct" and go to Not for you (the student can still move them); existing links to old announcements stay.
  - Future learning records (Phase 4) keep their course link; the course shows a "Dropped" label.

### 4.5 Tuition and fee tracking (O8a, O8b, O11)

A private ledger. It never talks to the university and there is **no payment gateway**: CoursePilot never moves money.

- **Fees**: label ("Tuition, Semester I"), kind (tuition, registration, exam, library, accommodation, other), amount and currency, optional term or academic year, optional due date, notes.
- **Payments** on a fee: amount, date, kind (payment, discount/scholarship, refund), method (free text: bank transfer, Telebirr, cash...), reference number, note. Receipt files come with O8b.
- **Balance** is always calculated, never stored: amount − payments − discounts + refunds. Status: Paid, Partly paid, Unpaid, Overdue (due date passed and balance > 0), In credit (paid more than owed). Same approach as "grade so far" (ADR-014).
- **Currency**: each fee has one ISO currency code; no conversion. Totals are shown per currency. The form remembers the last currency used rather than guessing one.
- **Deadlines**: fee due dates appear on the calendar and the deadlines page, and can have reminders (the `Reminder` table gets a fourth target, `feeItemId`).
- **Wording rules:** the page header says "Your own record of fees and payments. CoursePilot doesn't check payments with your university." Never "verified", "confirmed" or "cleared"; a status describes what the student recorded ("Paid in full by your records").
- **Privacy:** fee data is excluded from any future AI context unless the student asks about fees directly, and is included in export and account deletion like everything else.
- **O11 (later):** an Inbox announcement about fees with a full stated date can suggest "Add fee: Tuition due 15 Feb", which the student edits and confirms (same flow as ADR-025).
- **As built (O8a):** Amounts are stored as DECIMAL(12,2) and all sums are done in whole cents, so 0.1 + 0.2 never shows up as 0.30000000000000004. Status labels: "Paid in full", "Partly paid", "Not paid", "Overdue", "Paid more than owed". A fee has no time of day, so a "1 day before" reminder counts back from 09:00 on the due date in the student's time zone. A fee that is paid in full shows as done on the calendar and leaves the deadlines list. The fee form offers a term but not an academic year yet. The Fees page header also says CoursePilot "never takes or sends money".
- **As built (O8b):** Receipts are attached to a saved payment (one small form per payment, "Attach a receipt"), up to 5 each. Bytes are written first, then the rows in one transaction; if the transaction fails the bytes are removed. On delete it is the other way round: rows first, then bytes, so a failure can only leave an unreachable file, never a link to nothing. PDFs are not rewritten (that needs a PDF library); instead they are always downloaded, never shown inside CoursePilot. Images are re-encoded with `sharp`, which also applies the photo's rotation and drops EXIF data such as location. There is no account deletion yet; when it comes it must remove stored files too.
- **Receipts (O8b):** one or more files per payment (PDF, PNG, JPEG, WebP; ≤ 5 MB each). Stored privately (never a public URL), served only to the owner through a server route that checks `userId`, type checked from the file's bytes not its name, images re-encoded. Deleting a payment deletes its receipts; deleting the account deletes all files.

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

**Automatic recalculation (decided):** after any change to the student's institutions, programs, academic years, terms or courses (add, edit, drop, re-add, delete), CoursePilot re-runs matching on **all** their announcements. Rules:

- The original message (`SourceMessage`) is never touched; only the interpretation is recalculated.
- Read and saved states (`readAt`, `savedAt`) are kept as they are.
- Only system decisions change (`relevanceSetBy = SYSTEM`, course links with `setBy = SYSTEM`). Anything the student set by hand stays.
- Every change is logged in `AnnouncementRelevanceChange` (before, after, what triggered it, new reasons) and explained on the announcement: "Moved from Needs review to For me on 11 Dec because you added CS201". The Inbox shows a one-time note: "4 announcements were re-sorted after your course change. [See what changed]".
- Uncertain items stay in Needs review; "Not for you" items stay under All and in search. Nothing is deleted or hidden for good.
- It runs after the save returns (Next `after()`), in batches; a failure is logged and the next change or Inbox visit retries it, so the save itself never fails because of the Inbox.

**As built (O4, see ADR-032 "As built"):** `INSTITUTION` is not a stored fact; the student's own institution named in the text adds a "match" reason, and other institutions can't be recognised until the directory (O6). Existing course links are never removed, and links the student removed are never re-added. A failed run is retried on the next profile change, not on an Inbox visit. The note reads "N announcements were sorted again", lists up to five with their reasons, and stays until "Got it".

## 5. Data model changes

All tables keep `userId` and `where: { id, userId }` (ADR-007). Dates without times are `DATE`; money is `DECIMAL(12,2)`.

### Extended

| Table | Change | Why |
|---|---|---|
| `Institution` | `directoryId?` → `InstitutionDirectoryEntry` (SET NULL), `logoFileId?` → `StoredFile` (O9) | Know it came from the directory; optional logo |
| `Program` | `cohort String?` (free text, e.g. "2023 batch", "Section B") | Requirement 3 and Inbox matching |
| `Course` | no new columns; history goes in `CourseChange` | Keep the current state simple |
| `Reminder` | `feeItemId?` + CHECK constraint updated to "exactly one of four" (O8a) | Fee deadlines |
| `FactName` enum | `INSTITUTION`, `FACULTY`, `COHORT`, `TERM` | New Inbox facts |
| `Profile.onboardedAt` | Start using it: set when the student hides the setup card | Already exists, unused |

### New

| Table | Fields | Why it is needed |
|---|---|---|
| **InstitutionDirectoryEntry** (O6) | `id`, `slug` (unique, stable), `name`, `shortName?`, `aliases String[]`, `country`, `website?`, `source`, `active` (default true), `createdAt`, `updatedAt` | Read-only to the app, **not per user** (the only shared table; public facts, no student data). Upserted from a reviewed data file by a seed script, so it can grow without migrations; retired entries are set `active = false`, never deleted, so students' links survive. |
| **CourseChange** (O3) | `id`, `userId`, `courseId` (CASCADE), `kind` (`ADDED`/`DROPPED`/`READDED`/`COMPLETED`/`STATUS_CHANGED`/`DETAILS_CHANGED`), `effectiveOn DATE` (when it happened at university), `fromStatus?`, `toStatus?`, `details Json?` (changed fields, old → new), `note?`, `createdAt` (when it was recorded) | Append-only history of adds, drops and edits. The migration back-fills one `ADDED` row per existing course from its `createdAt`. |
| **FeeItem** (O8a) | `id`, `userId`, `termId?` / `academicYearId?` (SET NULL), `label`, `kind` (`TUITION`/`REGISTRATION`/`EXAM`/`LIBRARY`/`ACCOMMODATION`/`OTHER`), `amount DECIMAL(12,2)`, `currency CHAR(3)`, `dueDate DATE?`, `note?` | What is owed |
| **FeePayment** (O8a) | `id`, `userId`, `feeItemId` (CASCADE), `kind` (`PAYMENT`/`DISCOUNT`/`REFUND`), `amount DECIMAL(12,2)` (> 0, CHECK), `paidOn DATE`, `method?`, `reference?`, `note?` | Payment history; balance is derived |
| **StoredFile** (O8b) | `id`, `userId`, `storageKey` (unique), `originalName`, `mimeType` (detected), `sizeBytes`, `sha256`, `createdAt` | One private file. Generic so logos and the Library (3.4/3.5) reuse it. |
| **FeeReceipt** (O8b) | `id`, `userId`, `feePaymentId` (CASCADE), `fileId` → `StoredFile` | Several receipts per payment. |
| **AnnouncementRelevanceChange** (O4) | `id`, `userId`, `announcementId` (CASCADE), `fromRelevance`, `toRelevance`, `trigger` (built as `COURSES_CHANGED`/`STUDIES_CHANGED`/`TERMS_CHANGED`: the finer split added nothing the reasons don't already say), `reasons Json`, `noticedAt?`, `createdAt` | Explains every automatic change; append-only. |

Not added on purpose: a stored balance or fee status (derived, ADR-014 style); a separate "Registration" table between Term and Course (a course already belongs to one term, and retaking a course in a later term is a new course row); a "verified" flag on fees.

## 6. Architecture decisions

Recorded as **Accepted** in `ARCHITECTURE_DECISIONS.md`: ADR-028 (setup optional, computed from data, AI pluggable), ADR-029 (course history log; drop vs delete), ADR-030 (curated, growable institution directory), ADR-031 (personal fee ledger, no gateway), ADR-032 (automatic, explained Inbox recalculation). ADR-033 (private file storage, built with receipts in O8b).

## 7. Owner's decisions (2026-12-11)

1. **Order:** O1 → O7 approved provisionally; keep the sequence unless a technical dependency requires a change, and explain any change before making it.
2. **Fees:** right after O7: payment records, outstanding balances, payment dates, receipt attachments, payment history. No payment gateway. Because receipts need file storage, the owner chose (same day) to ship the ledger first (O8a) and private file storage + receipts right after (O8b).
3. **Directory:** small, manually curated list; the GitHub dataset is not reused without a verified license; manual institution creation stays; the table is designed to grow.
4. **Drop vs delete:** drop = removed from current enrollment, history kept, and it must not erase learning activities, notes or completed work. Delete = permanent, with an explicit destructive confirmation.
5. **AI:** manual onboarding must work first; the design lets AI plug in later, and the AI service is never a dependency of registration or basic profile management.
6. **Inbox:** recalculate relevance automatically when institution, program, academic year, semester or courses change; keep originals, read and saved states; explain changes; keep uncertain items reachable; never silently delete history.

## 8. Limits to be honest about

- The rules parser only reads course codes it recognises (letters + digits, e.g. `CS201`, `CoSc 2011`); unusual formats will show up as "Not recognised" for manual entry.
- Cohort matching across calendar systems (Ethiopian E.C. vs Gregorian) goes to Needs review rather than guessing.
- Until file storage exists, there are no logos or receipt files, only payment reference numbers.
- The directory will be small at first; anyone not in it types their institution, which works exactly as it does today.
- Fees are what the student records. CoursePilot can't know whether the university received a payment.
