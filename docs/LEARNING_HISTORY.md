# Learning History (Phase 4) — Audit and Plan

> **Status: Approved 2026-12-13 with the owner's decisions in §7.** H1–H6 built: Phase 4 is complete (H7 deferred until after Phase 5). Increments ship one small PR at a time, each reviewed and merged by the owner before the next starts. `DEVELOPMENT_ROADMAP.md` (section "Phase 4") stays the status list.
>
> _Audited against `main` @ `7a8eb0e` (after PR #37, Phase 3 complete)._

## 1. What Phase 4 adds, in one paragraph

Phases 2 and 3 record **what a student has** (courses, deadlines, spaces, topics, resources). Phase 4 records **what they did and learned**. After a study session the student writes a short journal entry: what kind of work it was (studied, watched, practiced, …), when and for how long, which course, space, topics and resources it was about, and a reflection (what I learned, what I practiced, what confused me, what's next). Over weeks those entries become a searchable history: a timeline, a history per topic, a list of open questions, and a "continue where I left off" shortcut. This is the product's main differentiator (`PRODUCT_REQUIREMENTS.md`: "a connected, searchable, persistent record of the learning journey"), and it is the data Phase 5 AI will later read and cite.

## 2. Audit: what already exists

| Need | Exists today | Gap |
|---|---|---|
| Journal activities | Designed only (`DATABASE_DESIGN.md`: `LearningActivity`, `ActivityTopic`, `ActivityResource`, `ActivityEvidence`). `/journal` and `/history` are "Coming soon" pages (`src/lib/navigation.ts`). | Tables, service, pages. |
| Things to link an activity to | **Built**: `Course` (Phase 2), `LearningSpace`, `Topic` (space or course topics, one level of subtopics), `Resource` (Library, incl. uploaded files) (Phase 3). | Join tables to activities. |
| Understanding | **Built**: `Topic.understanding` + `understandingUpdatedAt`, set only by the student on the space/course page. | **No history** of changes, so "understanding over time" (`USER_FLOWS.md` §7) is impossible today. Needs a small log table. |
| Notes | **Partly built**: Library has `NOTE` entries (title + plain text in `description`, ≤ 5,000 characters, L4); long Quick Capture text becomes a note (L6). | No Markdown, no link from a note to an activity. Planned separate `Note` table would duplicate this (§6, Q3). |
| Search | Library searches title/author/site/file name with `ILIKE` (L4/L5). Inbox has its own search. | No full-text search; no index over activities. |
| Dashboard | "Recent activity" and "Recent projects" cards are honest Phase 4 empty states (`dashboard/page.tsx`). | Wire to real data. |
| Time zone | `Profile.timezone` exists and is already used for terms and calendar days. | Reuse for "today" and day grouping. |
| Skills / projects | Designed only (`Skill`, `Project`, `SkillEvidence`), marked "Phase 4+ / post-MVP polish". | See §6, Q6. |

## 3. Scope and order (approved)

| # | Item | Roadmap | Depends on | Size |
|---|---|---|---|---|
| H1 ✅ | **Record a learning activity.** Type (Studied, Watched, Read, Attended, Practiced, Created, Reviewed, Questioned, Assessed), title, date (default today in the student's time zone) and optional time, optional duration, optional course and/or space, any number of topics and Library resources, and the four reflection fields. Optionally update the understanding of each linked topic from the same form; every understanding change (here or on the topic outline) is logged. `/journal` list (newest first, paged), `/journal/new`, entry page, edit, delete with confirmation. "Record learning" button on the dashboard, course pages, space pages and topics, pre-filling that context. The "Journal" nav item goes live; "History" leaves the menu and `/history` redirects to `/journal` (§7, 2). Evidence: the form links existing Library resources, and "Upload a file" saves the file to the Library first, then links it (§7, 7). | 4.1 | Phase 3 | L |
| H2 ✅ | **Timeline with filters.** Entries grouped by day, filters for date range, course, space, topic and type (combined with AND, kept in the URL so a filtered view can be bookmarked), cursor paging. Dashboard "Recent activity" card. Activities listed on course and space pages. | 4.3 | H1 | M |
| H3 ✅ | **Topic history.** A page per topic: every activity, note and resource linked to it, its understanding changes over time (from the H1 log), and its open questions. Linked from the topic outline and the timeline. | 4.4 | H1, H2 | S |
| H4 ✅ | **Notes in Markdown.** Library notes get a Markdown body with a preview and a safe renderer (no raw HTML, links open as plain links), a longer limit, and can be linked to activities (and written from an activity's page). Existing notes and their links to spaces, courses and topics stay exactly as they are; plain text is already valid Markdown (§7, 3). | 4.2 | H1 | M |
| H5 ✅ | **Full-text search.** One search box over journal entries (title, description, reflections), notes, Library entries (incl. text read from files) and topics, using Postgres full-text search with a GIN index; results show where the match came from and jump to the item. Works together with the H2 filters. Language-neutral with prefix matching, tested with Amharic text (§7, 4 and §4). | 4.5 | H1–H4 | M |
| H6 ✅ | **Open questions, practice and Continue.** "What confused me" makes an entry an open question until the student marks it resolved (optionally writing the answer). A Questions view, a "Needs practice" view (topics marked Needs review, or Studying with no Practiced activity in a while — only from the student's own data), and **Continue** on an entry: opens its linked notes/resources and starts a new entry pre-filled with the same links. Dashboard "Continue learning" card. | 4.6, 4.7 | H1–H3 | M |
| H7 | **Projects and skills (minimal).** **Deferred until after Phase 5** (§7, 6). The dashboard "Recent projects" card stays an honest "Coming soon". | 4.8 | — | — |

Each increment: Prisma migration, service with cross-user authorization tests, Zod-validated actions returning `{ ok, data | error, fieldErrors }`, pages with axe tests (light and dark), docs updated, own `feature/…` branch → PR into `main`. Each PR explains what it adds and why before the next one starts.

**Deliberately not in Phase 4:** AI anything (Phase 5: suggested entries, summaries of a week, "ask my history"; when it comes, AI-made entries must be confirmed before they appear, AI-4); edit history of entries; streaks, points or leaderboards; a knowledge graph (KB-4, post-MVP); recording timers that run in the background; importing from other apps.

## 4. Data model (first cut; details in each PR)

- `LearningActivity` — `userId`, `type`, `title`, `description?`, `occurredAt` (timestamptz; a date-only entry is stored at noon in the student's time zone so it never slips to another day), `hasTime` (whether the student gave a time), `durationMinutes?` (1–1440), `courseId?` (SET NULL), `learningSpaceId?` (SET NULL), `learned?`, `practiced?`, `confusedBy?`, `nextSteps?`, `questionResolvedAt?`, `questionAnswer?`, `origin` (`USER` now). CHECKs: title not blank, duration in range, `questionResolvedAt` only when `confusedBy` is set. Index `(userId, occurredAt DESC)`.
- `ActivityTopic`, `ActivityResource` — join tables with `userId`; unique per pair; deleting the activity, topic or resource removes only the link. Both sides checked to belong to the user in one transaction (same rule as `SpaceCourse`).
- `TopicUnderstandingChange` — `userId`, `topicId` (CASCADE), `from?`, `to`, `activityId?` (SET NULL), `changedAt`. Append-only. Back-filled with one row per existing topic (its current level, dated `understandingUpdatedAt`, marked as the starting point).
- Notes (H4, if Q3 = a): `Resource.description` keeps holding a note's text, now read as Markdown, limit raised (e.g. 50,000 characters for `NOTE`); activity ↔ note goes through `ActivityResource`. No new table.
- Search (H5, built as ADR-041 describes: GIN expression indexes over `IMMUTABLE` SQL functions instead of generated columns, and the Ethiopic marks are always turned into spaces because under `LC_CTYPE=C` Postgres does not split on them). Planned: a generated `tsvector` column + GIN index on `learning_activity`, `resource` and `topic`, written as SQL in the migration (Prisma can't express it; same approach as the topic name index in L2). Text-search configuration `simple` (no stemming, no English stop words), so every language is indexed word for word; each typed word becomes a prefix query (`word:*`). Amharic needs checking rather than assuming: H5 adds tests that index and find Ethiopic-script text, including words separated by the Ethiopic word space `፡` (U+1361) and ended by the full stop `።` (U+1362), which Postgres may not treat as separators. If it doesn't, those marks are turned into spaces before indexing. Search terms go through `websearch_to_tsquery`-style parsing in code, never string-built SQL.
- Deleting a course or space keeps the student's journal entries (link set to null); dropping a course (O3) never touches them.

## 5. Decisions to make (ADRs written when answered)

- **ADR-039 Journal entries and the understanding log** (accepted, built in H1): what an entry stores, date handling, and why understanding changes are logged (append-only) rather than inferred.
- **ADR-040 Notes live in the Library** (accepted, built in H4): one note type, Markdown rendered without raw HTML.
- **ADR-041 Full-text search** (accepted, built in H5): `simple` configuration with prefix matching, Ethiopic punctuation handling, what is indexed, how results are ranked.
- Projects and skills: no ADR now (deferred).

## 6. Questions for the owner (answered in §7)

1. **Order.** H1 → H7 as above, one PR each, waiting for your merge before the next? Recommended: **yes**. (H1 is the biggest; everything else reads its data.)

2. **One section or two in the menu.** The menu currently has both "Journal" and "History" as Coming soon.
   - **a. One section, "Journal" (recommended):** `/journal` is where you record entries *and* browse them (timeline, by topic, questions, search as tabs). "History" disappears from the menu and `/history` redirects to `/journal`. Fewer places to look; the journal *is* the history.
   - **b. Two sections:** "Journal" to write, "History" to look back. Matches the old plan, but both pages list the same entries.

3. **Notes.** The Library already has note entries (plain text).
   - **a. Upgrade Library notes (recommended):** notes stay in the Library, gain Markdown with a preview, a longer limit, and links to journal entries. One place for every note; existing notes keep working (plain text is valid Markdown).
   - **b. A separate Notes section** with its own table, as first designed; Library notes stay plain or get moved over. Two kinds of "note" to explain.

4. **Search language.** Postgres full-text search can either understand English word forms (searching "practice" also finds "practicing") or treat every word as-is, which works the same for any language (English, Amharic, Afaan Oromo, …) but needs the exact word or its beginning.
   - **a. Language-neutral, with prefix matching (recommended):** "prac" finds "practice" and "practicing"; Amharic text is searchable too.
   - **b. English word forms:** better for English, worse for anything else.
   Do you (or your classmates) write notes in Amharic or another language besides English?

5. **Understanding from the journal.** When you record an entry, should the form let you update the understanding of each topic you linked (e.g. "Recursion: Studying → Practiced"), logging the change with that entry? Recommended: **yes, optional per topic**; nothing changes unless you pick a new level, and the app never changes it by itself.

6. **Projects and skills (H7).** The roadmap lists "Skills, projects, evidence (minimal)", but the data design calls it post-MVP.
   - **a. Defer (recommended):** finish H1–H6, do Phase 5 AI, and come back to projects/skills with real journal data to build on. The dashboard "Recent projects" card stays an honest "Coming soon".
   - **b. Minimal now:** projects (title, description, links, space/course, dates) and skills (name), each skill showing the journal entries, resources and projects you attached as evidence; the level is a count of evidence, never an AI guess.

7. **Evidence on an entry (JOUR-4).** Recommended: evidence is simply a Library resource linked to the entry; the entry form can pick existing resources, and an "Upload a file" button there saves the file to the Library first and links it. No second place where files live. OK?

## 7. Owner's decisions (2026-12-13)

The owner approved all seven recommendations.

1. **Order:** H1 → H7, one PR at a time. Each waits for the owner's review and merge before the next starts. Work on H1 starts only after this plan is merged.
2. **Navigation:** one main section, **"Journal"**, holding Timeline, Topics, Questions and Search.
3. **Notes:** upgrade the existing Library notes to Markdown; no separate Notes section. Existing notes and their links are preserved.
4. **Search:** language-neutral with prefix matching, for English, Amharic and other languages, so students can search their records whatever language they write in. The implementation must be **verified with Amharic Unicode text**, not assume English stemming works (see §4, Search).
5. **Topic understanding:** an entry can optionally update the understanding of its linked topics. Every change is logged so students can see how their understanding develops; each topic's existing level is kept as the starting record.
6. **Projects and skills:** deferred until after Phase 5 (AI).
7. **Evidence:** a Library resource linked to the journal entry. Uploading from the entry saves the file to the Library first, then links it.

Also required for every increment: everything stays private with ownership checked on the server, existing features keep working, pages follow the approved design (Slate & Cobalt, light and dark, WCAG 2.2 AA), docs and tests are updated, and each PR is explained before moving on.
