# User Flows — CoursePilot

> Status: **Planned** flows. Each flow notes its roadmap phase.

## 1. Registration (Phase 1)

```mermaid
flowchart TD
  L[Landing page] --> SU[Sign up: name, email, password]
  SU -->|invalid| SUE[Show field errors] --> SU
  SU -->|email already used| SUX[Generic error: could not create account] --> SU
  SU -->|ok| P[Profile created with defaults]
  P --> D[Dashboard with empty states + 'Get started' checklist]
```

1. User opens `/sign-up`, enters name, email, password (min 8 chars).
2. Server validates; Better Auth creates User + Account; our hook creates a Profile.
3. User lands on `/dashboard`. Every widget is empty and offers the action that fills it.

Sign in: `/sign-in` → email + password → dashboard. Wrong credentials show one generic message (no hint which field was wrong). Password visibility toggle on both forms.

## 2. Institution setup (Phase 2)

1. Academic → "Add institution". Search existing (user's own) or type a new name.
2. New names are saved with `isUserEntered = true`; shown with a neutral "Added by you" label, never a verified badge.
3. Add Program → Academic Year → Term, each as a small form with sensible defaults (e.g. term dates suggested from the year).
4. The user can skip the hierarchy and create a course directly; it can be filed into a term later.

## 3. Course creation (Phase 2)

1. From a term page or Academic → "New course".
2. Fields: title (required), code, description, credits, status.
3. After saving, the course page shows tabs: Overview, Topics, Resources, Activities, Assignments & Exams.

## 4. Independent learning (Phase 3)

1. Learn → "New Learning Space" (e.g. "Web Development").
2. Add goals ("Build a portfolio site by March").
3. Add topics/subtopics, optionally link a formal course.
4. Space page shows goals, topics with understanding status, recent activities, resources.

## 5. Resource capture (Phase 3, as built in L4–L6)

```mermaid
flowchart TD
  QC[Dashboard Quick Capture box] --> Q{Web address?}
  Q -->|yes| R2[Link or YouTube entry]
  Q -->|no| R4[Other entry, or a note if long]
  ADD[Library: Add / Upload a file] --> T{Type}
  T -->|File| UP[Check type from bytes → private storage] --> R[FILE entry: READING]
  T -->|Link / YouTube / Course| URL[Validate http-s URL] --> R2
  T -->|Book / Note / Other| M[Typed details] --> R3[Entry]
  R --> J[Read text in the background, no AI]
  J -->|text| RD[Text ready]
  J -->|none| NT[No text found]
  J -->|error or stuck 10 min| F[Couldn't read + Try again; file kept]
  R2 --> L[Link to spaces, courses, topics]
  R3 --> L
  RD --> L
```

The entry page shows the reading status and refreshes itself while reading. Images are stored and previewed but not read (that needs AI, Phase 5).

## 6. Recording a learning activity (Phase 4, H1 built)

1. "Record learning" (dashboard, Journal, course page, space page, or the notebook button on a topic; that context is filled in).
2. Choose what you did (Studied, Watched, Read, Attended, Practiced, Created, Reviewed, Questioned, Assessed), title, date (default today, not in the future), optional time and duration.
3. Optionally pick a course and a space, tick topics (grouped by space and course) and Library entries, and upload a file as evidence (saved to the Library first, then linked).
4. Reflection: what I learned, practiced, what confused me, what's next. For each ticked topic, optionally pick a new understanding level; the change is logged with the entry.
5. Save → the entry page. It appears at the top of the Journal. (Under each linked topic, and in Journal → Questions when "What confused me" is filled.) Topics can't be created from the form yet; add them on the space or course page.

## 7. Learning history retrieval (Phase 4)

- **Timeline** (H2 built): `/journal` lists entries newest first, grouped by day, with "Filter entries" (what you did, course, space, topic, date range); the URL keeps the filters. Course pages, space pages and the dashboard show recent entries. A search box comes with H5.
- **Write a note from an entry** (H4 built): on a journal entry, "Write a note" opens the Library note form with the entry's space or course pre-ticked. Write in Markdown, check it under Preview, save: the note is in the Library, attached to the entry, and you return to the entry. The note's page shows it rendered and lists the entries that used it.
- **Search** (H5 built): Journal → Search, type one or more words (or their beginnings) and press Search. Results come grouped as journal entries, Library and topics, each with the matching text marked; open one to go to it. "Filter entries" narrows journal entries by type, course, space, topic and dates and keeps the words.
- **Resolve a question** (H6 built): Journal → Questions → "Mark resolved" on an entry, optionally write what you found out, Save as resolved. It moves to Resolved; "Reopen" puts it back.
- **Continue** (H6 built): on an entry (or the dashboard's Continue learning card) press Continue. The form opens with the same links ticked and "Where you left off" above it; save, and the two entries link to each other.
- **Topic view** (H3 built): Journal → Topics lists every topic; `/journal/topics/[id]` shows its understanding over time, every entry about it (or its subtopics), what confused you, and its Library entries (notes included). Reached from the Topics tab, the History button on a topic outline, an entry's topic list or a topic chip on the timeline. Confusions are resolved from Journal → Questions or the entry page.
- **Resume:** each activity has "Continue" which opens linked notes/resources and pre-fills a new activity.
- Example "What was I learning about React three weeks ago?" → filter topic = React, date = that week. In Phase 5 the AI assistant runs the same query and cites the results.

## 8. AI interactions (Phase 5)

```mermaid
sequenceDiagram
  participant U as User
  participant AI as AI assistant
  participant S as Services
  U->>AI: "Organize my new uploads"
  AI->>S: read user's resources/topics (scoped)
  AI-->>U: Proposed actions list (PROPOSED, labelled as AI)
  U->>AI: Approve 3, reject 1
  AI->>S: execute approved actions via normal services
  S-->>U: Results + undo where possible
```

- Copilot answers are labelled "AI" and list sources.
- Proposals never apply themselves. Deleting anything or changing academic records always asks, whatever the autonomy setting.
- If AI could not read a resource (no transcript, paywall), it says so instead of summarizing.

## 9. Account management (Phase 1 / Phase 6)

- Settings → Profile, Preferences (theme, timezone, AI autonomy), Data.
- Data → "Export my data" downloads JSON (Phase 6).
- Data → "Delete account": type email to confirm → all data deleted → signed out.

## 10. Learning about CoursePilot before signing up (Phase 2C)

1. Landing page: headline, what it does, features each marked Available or Coming soon, how the AI works, what is collected and why.
2. "What we collect" links to `/privacy` (plain language).
3. "Create your free account" → sign-up form, with one line about stored data → dashboard. No onboarding wall.

## 11. Setting up studies (Phase 2C)

```mermaid
flowchart TD
  D[Dashboard: 'Set up your studies' card] --> S1[1 Institution: search or type]
  D -->|Hide this| D2[Dashboard without the card]
  S1 -->|Continue or Skip| S2[2 Program: name, faculty, department, year, batch]
  S2 -->|Continue or Skip| S3[3 Current term: name, type, dates]
  S3 -->|Continue or Skip| S4[4 Courses: type rows or paste a list]
  S4 -->|Paste| P[Review table: each row shows its source line] -->|Add these courses| S5
  S4 -->|Continue| S5[Done: what's filled, Inbox now uses it]
  S1 -. leave any time, everything saved .-> D
```

Each step saves on Continue. The card's checklist comes from real data, so it resumes at the first empty step. Later, AI can fill the review table from a PDF or photo, but only with values it can quote.

## 12. Adding and dropping a course (Phase 2C)

1. Course page → **Drop course** → choose the drop date, optional note.
2. The dialog lists what stays (open assignments, exams, reminders) and says their reminders will be dismissed and they leave upcoming lists.
3. Confirm → status Dropped, a history entry is written, the Inbox re-sorts recent announcements; nothing is deleted.
4. **Re-add** reverses it with a new history entry. **Course history** shows every term's courses and their changes.
5. **Delete** (Danger zone, separate from Drop): the dialog lists everything that will be permanently removed, and the button stays disabled until the course name is typed. Journal entries and notes are kept and unlinked.

## 13. Recording a fee and a payment (Phase 2C)

1. Academic → Fees → **Add fee**: label, kind, amount + currency, term, due date.
2. The fee shows "Unpaid · due 15 Feb" and appears on the calendar; optional reminder.
3. **Record payment**: amount, date, method, reference → status becomes Partly paid or Paid, balance recalculated.
4. **Attach receipt** (after O8b): PDF or image, stored privately; opened only by its owner.
5. The page always says this is the student's own record; CoursePilot doesn't check payments with the university and doesn't take payments.

## 14. Inbox after a profile change (Phase 2C)

1. The student drops CS201 (or edits their program, year, term or institution). The save finishes first.
2. In the background, CoursePilot re-matches all their announcements, changing only decisions it made itself.
3. Next Inbox visit: "4 announcements were re-sorted after your course change. See what changed."
4. Each moved announcement shows the change and why ("Moved from For me to Not for you on 11 Dec: mentions CS201, which you dropped on 3 Oct"). Read and saved marks are unchanged; nothing disappears: Not for you items stay under All and in search, and the student can move any item back.

