# Learning Hub (Phase 3) — Audit and Plan

> **Status: Approved 2026-12-12 with the owner's decisions in §7.** Built one increment at a time; the owner reviews each PR before the next starts. `DEVELOPMENT_ROADMAP.md` (section "Phase 3") stays the status list; items ship one small PR at a time, in the order below.
>
> _Audited against `develop` @ `2ede9aa` (after PR #29)._

## 1. What Phase 3 adds, in one paragraph

Phases 1–2 cover **formal** study: courses, deadlines, exams, the Inbox, fees. Phase 3 adds the **independent** side. A student creates a Learning Space for something they are learning on their own (for example "Web Development" or "English"), gives it goals and a topic outline, and marks how well they understand each topic. A Library keeps the things they learn from (links, YouTube videos, books, online courses, notes and uploaded files) in one place, each linked to the spaces, courses and topics it belongs to. The dashboard's "Personal learning" half, empty since Phase 1, starts showing real data.

## 2. Audit: what already exists

| Need | Exists today | Gap |
|---|---|---|
| Spaces, goals, topics | Designed only (`DATABASE_DESIGN.md`: `LearningSpace`, `LearningGoal`, `Topic`, `SpaceCourse`). `/learn` and `/library` are "Coming soon" pages (`src/lib/navigation.ts`). | All tables, services, pages. |
| Subject icons | Illustration set + `EmptyState` (PR #29) with a note that subject tiles wait for Phase 3. `lucide-react` installed. | A subject icon + colour on each space. |
| Library entries | Designed only (`Resource`, `ResourceLink`). | All of it. |
| File upload | **Built**: `StoredFile`, `FileStorage` (local disk now, S3-compatible at deployment), type sniffing, owner-only download route (ADR-033). | Reuse; widen the allowed types and size for the Library. |
| Text extraction | **Built** for Telegram files: `src/modules/files/read-text.ts` reads PDF and .docx with limits, run in `after()` (ADR-035). | Reuse for Library uploads; show status. |
| Background jobs | ADR-021 (`Job` table + worker) is still **Proposed**; everything so far runs in the request or in `after()`. | Decide for Phase 3 (§5, Q4). |
| Dashboard | "Personal learning overview" section with honest empty cards. | Wire cards to real data. |
| Course ↔ learning link | `Course` exists; `Task` has `courseId` only. | `SpaceCourse` join; course page lists linked spaces/resources. |

## 3. Scope and order (proposed)

| # | Item | Roadmap | Depends on | Size |
|---|---|---|---|---|
| L1 ✅ | **Learning Spaces + goals.** Create/edit/archive a space with title, description, subject icon and colour; goals with optional target date and status (open/done/dropped). `/learn` list, `/learn/[id]` page. Nav item goes live. | 3.1 | — | M |
| L2 ✅ | **Topics + understanding.** Topic outline inside a space (subtopics one level deep at first), understanding status `ENCOUNTERED → STUDYING → PRACTICED → DEMONSTRATED`, plus `NEEDS_REVIEW`. Only the student changes it (no AI yet). | 3.2 | L1 | M |
| L3 ✅ | **Link spaces ↔ courses.** A space can link to any of the student's courses; the course page shows linked spaces. Topics can belong to a course too. | 3.3 | L1, L2 | S |
| L4 ✅ | **Library: saved links and manual entries.** Types: link, YouTube, book, online course, note, other. URL validated on the server; YouTube ID parsed from the URL. Each entry links to spaces, courses and topics (`ResourceLink`, exactly one target per row). `/library` with type filter and search by title. Previews: see Q2. "Updated" date shown. | 3.4 | L1–L3 | M |
| L5 ✅ | **Library: file upload + text reading.** Upload PDF, Word, images (and maybe more, Q3) through the existing storage. Text read in the background with the existing reader; the entry shows *Reading… / Text ready / No text found / Couldn't read*. Also closes the Inbox gap "save attachment to Library" (I4). Built as decided in §7: PDF, Word, PNG, JPEG, WebP, TXT, Markdown, ≤ 20 MB; images previewed, not read; Try again after a failure or a read stuck for 10 minutes; the file is never touched by reading (ADR-038). | 3.5, 3.6 | L4, ADR-033/035 | M |
| L6 ✅ | **Quick Capture + dashboard cards.** A "Save to Library" box on the dashboard (paste a link or a title); dashboard cards for active spaces, recently saved resources, goals due soon, topics that need review. | 3.7, 3.8 | L1–L5 | S |

Each item: Prisma migration, service with cross-user authorization tests, Zod-validated actions, pages with axe tests, docs updated, own `feature/…` branch → PR into `main` (`develop` was retired on 2026-12-13).

**Deliberately not in Phase 3:** AI summaries and topic suggestions (Phase 5), journal and activities (Phase 4), related-topic graph (`TopicRelation`, later), full-text search (4.5; L4 searches titles only), drag-and-drop reordering.

## 4. Data model (first cut; details in each PR)

- `LearningSpace` — `userId`, `title`, `description?`, `icon` (one name from a fixed list), `color` (one of a fixed set of token names), `archivedAt?`. Unique `(userId, title)`.
- `LearningGoal` — `userId`, `learningSpaceId`, `title`, `targetDate?`, `status`, `completedAt?`.
- `Topic` — `userId`, `name`, `parentId?`, `learningSpaceId?`, `courseId?`, `understanding`, `origin` (`USER` now, `AI` in Phase 5). Unique `(userId, parentId, name)` scoped to its space.
- `SpaceCourse` — join, both sides checked to belong to the user in one transaction.
- `Resource` — `userId`, `type`, `title`, `url?`, `youtubeId?`, `author?`, `description?`, `storedFileId?`, `textStatus`, `extractedText?`, preview fields (Q2).
- `ResourceLink` — `resourceId` + exactly one of `learningSpaceId` / `courseId` / `topicId` (database CHECK).

Icons and colours are stored as names from a list in code, not as free text, so a page can never render an arbitrary class or a raw colour.

## 5. Decisions to make (ADRs written when answered)

- **ADR-036 Subject icons** (accepted, built in L1): a curated list of ~30 lucide icons (code, calculator, flask, globe, languages, music, palette, book, …) and the theme's chart colours, picked by the student; no uploads, no AI-generated art (DESIGN.md imagery rules).
- **ADR-037 Link previews** (accepted, built in L4): plain tiles, no outside requests.
- **ADR-038 Library uploads and background reading** (accepted, built in L5).
- **ADR-038 Library processing** (Q4): keep `after()` like ADR-035, or build the ADR-021 `Job` table now.

## 6. Questions for the owner (answered in §7)

1. **Order.** L1 → L6 as above? (Recommended: yes. Spaces first because Library entries link to them.)
2. **Link previews.** Options:
   - **a. Type tiles only (recommended to start):** each entry shows a tile with its type icon, the site's domain and, for YouTube, the video ID; no outside requests. Safe and private, but plain.
   - **b. Fetch the page's title and preview image on save:** the server downloads the URL the student typed (with the same safety checks as Moodle links: http/https only, no private network addresses, size and time limits) and stores the title and image as a private file. Nicer, more code to secure.
   - **c. YouTube thumbnails only:** load the thumbnail from YouTube's image server. Looks good for videos, but every page view tells Google which videos are in the library.
   Recommended: **a** in L4, then **b** as a follow-up increment if you want richer cards.
3. **Upload limits.** Proposed: PDF, Word (.docx), PNG/JPEG/WebP, plain text and Markdown; max **20 MB** per file (receipts stay 5 MB). PowerPoint and other types later?
4. **Background processing.** Recommended: keep `after()` for L5 (works now, no new process), and build the `Job` table when Phase 5 AI summaries need retries. Downside: if the server restarts mid-read, that file shows "Couldn't read" with a **Try again** button rather than retrying by itself.
5. **Topics depth.** One level of subtopics to start (Topic → Subtopic), or unlimited nesting? Recommended: one level now; the table already allows more later.

## 7. Owner's decisions (2026-12-12)

1. **Order:** L1 → L6. Each increment waits for the owner's review before the next starts.
2. **Previews:** option **a**, plain tiles: resource type, website domain and information already stored. No outside requests for previews for now.
3. **Uploads:** PDF, DOCX, PNG, JPEG, WebP, TXT, Markdown; max 20 MB per file. PowerPoint and other formats later. Images are stored and previewable even though their text is not read yet.
4. **Processing:** reuse the existing reader and the `after()` approach (ADR-035). Clear states and a **Try again** button when reading fails. **The original file is never deleted or lost when reading fails.** Keep the processing code behind a small function so it can move to a job queue (ADR-021) later.
5. **Topics:** Topic → Subtopic only for now; the table (`parentId`) stays able to hold deeper nesting.

Also required for every increment: spaces, resources, files and notes are private to their owner; ownership is checked on the server (not only hidden in the UI); existing features keep working; pages follow the approved design (Slate & Cobalt, light and dark); docs and tests are updated with each increment.
