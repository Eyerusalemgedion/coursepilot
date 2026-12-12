# Product Requirements — CoursePilot

> Status legend used across all docs: **Planned** (designed, not built), **In progress**, **Done** (built and tested).
> As of 2026-12-10 the Phase 1 foundation is **Done**: sign up / sign in / sign out (AUTH-1, AUTH-2), profile and preferences (AUTH-3, AUTH-4) and the dashboard layout with empty states (DASH-1, DASH-5). Everything else is **Planned**. `DEVELOPMENT_ROADMAP.md` is the up-to-date status list.

## 1. Vision

CoursePilot is a **Personal Learning Management System (PLMS)**: an AI-assisted platform that helps students manage formal education, organize independent learning, collect resources, document what they learn, and keep a persistent record of their knowledge and skills.

**Tagline:** *Your learning, organized. Your progress, remembered.*

CoursePilot should help a learner answer:

- What am I currently learning?
- What have I learned previously?
- What do I understand?
- What do I need to practice or review?
- Which resources helped me learn something?
- What should I learn next?

**Differentiator:** a connected, searchable, persistent record of the learning journey. CoursePilot must not become just another task manager or AI chatbot.

## 2. Target users

| Stage | Audience | Notes |
|---|---|---|
| Initial | University and school students | Need both academic structure (courses, deadlines) and self-study. |
| Long term | Anyone doing continuous learning | Must work with no institution at all. |

## 3. Product principles (source of truth)

1. **The user owns their record.** History stays when they change institutions or graduate. Export and deletion are first-class features.
2. **Hybrid by design.** Academic learning and independent learning are equally important.
3. **Two views of history.** Chronological timeline and topic-based history over the same records.
4. **AI assists, the user decides.** Copilot suggestions plus permission-based agent actions. AI output is always distinguishable from user-confirmed records.
5. **Evidence over scores.** Understanding and skill levels come from recorded evidence, never from AI-invented scores. Uploading a file or generating a summary does not mean the user understands it.
6. **No fake institutional status.** A manually entered institution is never shown as a verified partner.
7. **Honesty.** No mock data posing as features, no fake success messages, no AI claims about content it could not access.

## 4. Functional requirements (by module)

IDs are referenced from `FEATURE_SPECIFICATIONS.md` and `DEVELOPMENT_ROADMAP.md`.

### A. Authentication and personal workspace (`AUTH`)
- AUTH-1 Register and log in with email and password.
- AUTH-2 Log out; sessions expire.
- AUTH-3 View and edit profile (display name, avatar, timezone, education level).
- AUTH-4 Account preferences (theme, AI autonomy level, notifications).
- AUTH-5 Export all personal data (JSON, later also Markdown/CSV).
- AUTH-6 Delete account and all owned data, with explicit confirmation.

### B. Academic Hub (`ACAD`)
Hierarchy: Institution → Program → Academic Year → Term → Course → topics, resources, activities, assessments.
- ACAD-1 Add/edit institutions; custom institutions allowed and marked as user-entered.
- ACAD-2 Programs, academic years, terms (semester/trimester/quarter).
- ACAD-3 Courses with title, code, description, optional credits, status.
- ACAD-4 Link resources, notes, topics and activities to courses.
- ACAD-5 Assignments, examinations, academic events.
- ACAD-6 (Later) multiple concurrent affiliations.
- ACAD-7 (Done without logos, O6) Search for an institution among the student's own entries and a small, hand-curated directory that can grow; pick one or type a new one; optional uploaded logo (later). See `ONBOARDING_AND_ACADEMIC_RECORDS.md` §4.2.
- ACAD-8 (Done, O2) Batch/cohort on a program; the current term is worked out from term dates.
- ACAD-9 (Done, O3) Course registration history: record when a course was added, dropped, re-added or changed. Drop = no longer enrolled; it keeps every linked record (completed work, results, notes, learning activities) and only hides open items from upcoming lists. Delete = permanent, only after an explicit destructive confirmation. §4.4.

### C. Independent Learning Hub (`LEARN`)
- LEARN-1 Create/edit Learning Spaces (e.g. Web Development, English).
- LEARN-2 Learning goals per space.
- LEARN-3 Topics and subtopics.
- LEARN-4 Attach resources, notes, activities, projects.
- LEARN-5 Track progress (derived from goals and activity evidence).
- LEARN-6 A Learning Space can stand alone or link to courses.

### D. Learning Library and Universal Capture (`LIB`)
- LIB-1 Upload files (PDF, documents, images).
- LIB-2 Save URLs, YouTube links, books, online courses, personal notes.
- LIB-3 Edit metadata, categorize, search.
- LIB-4 Link resources to courses, spaces, topics.
- LIB-5 Show processing status (pending, processing, ready, failed, unsupported).
- LIB-6 AI summary on request or by preference; AI must state when content was not accessible.

### E. Learning Journal (`JOUR`)
- JOUR-1 Record a learning activity: title, description, type (Studied, Watched, Read, Attended, Practiced, Created, Reviewed, Questioned, Assessed), date, optional duration.
- JOUR-2 Link to course and/or Learning Space, multiple topics, multiple resources.
- JOUR-3 Reflection fields: what I learned, what I practiced, what confused me, what's next.
- JOUR-4 Understanding status and evidence attachments.

### F. Learning History (`HIST`)
- HIST-1 Chronological timeline.
- HIST-2 Topic-based history.
- HIST-3 Filter by date, course, space, topic; full-text search.
- HIST-4 Resume a previous session (open related notes/resources).
- HIST-5 List unresolved questions and topics needing practice.

### G. Knowledge Base (`KB`)
- KB-1 Notes (Markdown) linked to topics, resources, activities.
- KB-2 Topics/concepts with related-topic links.
- KB-3 Understanding statuses: Encountered, Studying, Practiced, Demonstrated, Needs review.
- KB-4 Visual graph — **post-MVP**.

### H. Tasks and Calendar (`TASK`)
- TASK-1 Tasks with due dates and completion status.
- TASK-2 Assignments, exams, study sessions, events linked to courses.
- TASK-3 Calendar (month/week/agenda).
- TASK-4 Reminders (in-app first; email later).

### I. Skills and Projects (`SKILL`)
- SKILL-1 Record skills, linked to topics and projects.
- SKILL-2 Projects with description and evidence, linked to spaces or courses.
- SKILL-3 Achievements and certificates.
- SKILL-4 Skill level justified by evidence records.

### J. AI Intelligence Layer (`AI`)
- AI-1 Copilot: summarize, explain, suggest categories/topics, generate practice questions, search history, recommend next steps.
- AI-2 Agent: prepare batches of organizational changes (topic links, drafts), which the user approves before execution.
- AI-3 Deletions and changes to academic records always need explicit approval.
- AI-4 AI must never fabricate activities, results or achievements.
- AI-5 Important answers cite the underlying records.
- AI-6 User-configurable autonomy level.

### K. Academic Inbox (`INBOX`) — proposed, see `ACADEMIC_INBOX.md`
- INBOX-1 Collect announcements only from sources the student explicitly authorizes (forwarding, OAuth, or an admin-added bot); never read private groups or accounts secretly.
- INBOX-2 Keep the original message and link unchanged next to CoursePilot's interpretation; mark each extracted fact as stated (with quote) or inferred.
- INBOX-3 Match announcements to the student's institution, program, year and courses, show the reason, and put uncertain items in "Needs review" instead of hiding them.
- INBOX-4 Students can correct classifications and mark items relevant / not relevant; corrections are kept.
- INBOX-5 Suggest tasks, calendar entries, deadline changes (showing old vs new) and library items; nothing is created or changed without confirmation.
- INBOX-6 Attachments are stored once (deduplicated), linked to the source, and never summarized unless their content was actually retrieved.
- INBOX-7 Settings show each source's real status, permissions, included channels/courses, last successful sync, manual sync and disconnect.
- INBOX-8 (Done, O4) Also match on institution, faculty, batch/cohort and term; a dropped course is given as a reason. Recalculate relevance automatically when institution, program, academic year, term or courses change: keep originals and read/saved states, keep the student's own corrections, explain each change, keep uncertain items reachable, never delete history (ADR-032). `ONBOARDING_AND_ACADEMIC_RECORDS.md` §4.6.

### L. Onboarding and introduction (`ONB`) — approved 2026-12-11, see `ONBOARDING_AND_ACADEMIC_RECORDS.md`
- ONB-1 (Done, O1) Before sign-up, the landing page explains what CoursePilot does, its features (marked Available / Coming soon from the same list the app uses), how the AI works, and what data is collected and why; a plain-language `/privacy` page.
- ONB-2 (Done, O5) No forced onboarding: sign-up lands on the dashboard; a dismissible "Set up your studies" card links to a guided setup.
- ONB-3 (Done, O5) Guided setup (institution, program, current term, courses): every step optional, saved as you go, resumable, editable later.
- ONB-4 (Done, O7) "Paste your course list": codes and titles found by rules, shown with their source line, confirmed before saving.
- ONB-5 (Later) AI-assisted setup from text, PDF or photo; every value must quote its source and the server rejects values whose quote isn't in the input. AI never fills a missing field.
- ONB-6 (Done for manual setup, O5) Registration and basic academic profile management never depend on the AI service; manual setup is complete on its own (ADR-028).

### M. Fees (`FEE`) — approved 2026-12-11, personal record-keeping only, no payment gateway
- FEE-1 Record tuition and other academic fees (kind, amount, currency, term, due date). **Done (O8a).**
- FEE-2 Record payments, discounts/scholarships and refunds with dates, method and reference; payment history per fee. **Done (O8a).**
- FEE-3 Outstanding balance and status are calculated, never stored; totals per currency, no conversion. **Done (O8a).**
- FEE-4 Fee due dates on the calendar and deadlines page, with optional reminders. **Done (O8a).**
- FEE-5 Attach receipt files to payments, stored privately (built right after the ledger, with the file storage layer, ADR-033). **Done (O8b).**
- FEE-6 Never claim that a payment is verified with the university; the UI says it is the student's own record. **Done (O8a).**

### Dashboard (`DASH`)
- DASH-1 Welcome message, Quick Capture, Record Learning.
- DASH-2 Academic overview: active courses, pending assignments, upcoming exams, calendar, deadlines, course progress.
- DASH-3 Personal overview: active spaces, recent activities, saved resources, topics studied, goals, topics needing practice, recent projects.
- DASH-4 Continue Learning, Recent Activity, Upcoming Tasks, AI recommendations.
- DASH-5 Every widget has a real empty state that points to the action that fills it.

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | Every private read/write is scoped to the signed-in user on the server. Server-side input validation. Secrets only in env vars. No IDOR. |
| Privacy | Users can export and delete all their data. AI providers receive only the content needed for a request. |
| Accessibility | WCAG 2.2 AA target: keyboard navigation, skip-to-content link, visible focus, colour contrast, alt text, labelled forms. |
| Performance | Dashboard first load under ~2.5s LCP on a mid-range phone; paginate long lists. |
| Responsiveness | Usable from 360px wide phones to desktop. |
| Reliability | Errors are shown honestly and logged; no silently swallowed errors. |
| Maintainability | Modular monolith, typed end to end, tests at unit/integration/e2e levels, docs kept in sync. |

## 6. MVP scope

**In:** Phases 1–5 of `DEVELOPMENT_ROADMAP.md` (auth, profile, dashboard, Academic Hub, tasks/calendar, Learning Spaces, Library with file+URL capture, Journal, notes, timeline + topic history, search, basic AI with approvals) and Phase 6 hardening.

**Academic Inbox (proposed 2026-12-11):** if approved, Phase 2B brings source integrations into scope, one optional connector at a time, starting with paste and Telegram forwarding (`ACADEMIC_INBOX.md` §8).

**Onboarding, academic records and fees (approved 2026-12-11):** Phase 2C adds ONB-1 to ONB-4 and ONB-6, ACAD-7 (without logos) to ACAD-9, INBOX-8, and FEE-1 to FEE-6 (ledger first, then receipts) to the MVP; logos and AI-assisted setup (ONB-5) come later (`ONBOARDING_AND_ACADEMIC_RECORDS.md` §3).

**Out (postponed):** offline support, visual knowledge graph, calendar sync to Google Calendar, automatic LMS integrations beyond the Academic Inbox plan, institutional admin portals, advanced AI autonomy, mobile apps, multi-affiliation UI.

## 7. Future features
Offline/PWA mode, knowledge graph, spaced-repetition review, LMS and calendar sync, sharing a public learning portfolio, collaborative study groups, verified institution directory.
