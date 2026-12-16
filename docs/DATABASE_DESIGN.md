# Database Design — CoursePilot

> Engine: PostgreSQL. ORM: Prisma. Status: **Planned** design. Only the tables listed under "Implemented" in `DEVELOPMENT_ROADMAP.md` exist in `prisma/schema.prisma`. Tables are added phase by phase with migrations.

## 1. Design rules

1. **Every private row has `userId`.** Even child rows (e.g. a Course under a Term) carry `userId` directly. This makes ownership checks a single `where: { id, userId }` and lets us index by user. The service layer also checks that linked parents belong to the same user.
2. **IDs** are strings (`cuid`) so they are not guessable sequential numbers.
3. **Timestamps:** `createdAt`, `updatedAt` on every table.
4. **Deleting a user cascades** to everything they own (account deletion requirement).
5. **Soft archive, not soft delete:** records the user "retires" (finished course, old space) get `archivedAt`. Real deletes are real.
6. **Many-to-many via explicit join tables** (e.g. `ActivityTopic`) so links can carry extra data later and are easy to query.
7. **Origin tracking:** content that AI can create has `origin` (`USER` | `AI`) and, where relevant, `confirmedAt`. AI-created rows are not "real" until confirmed.
8. **No duplicated data:** a Resource exists once and is linked to many courses/topics, not copied.

## 2. Entity overview

```mermaid
erDiagram
  User ||--|| Profile : has
  User ||--o{ Session : has
  User ||--o{ Account : has
  User ||--o{ Institution : "enters"
  Institution ||--o{ Program : offers
  Program ||--o{ AcademicYear : spans
  AcademicYear ||--o{ Term : contains
  Term ||--o{ Course : schedules
  User ||--o{ LearningSpace : owns
  LearningSpace ||--o{ LearningGoal : has
  LearningSpace }o--o{ Course : "links (SpaceCourse)"
  User ||--o{ Topic : owns
  Topic ||--o{ Topic : "parent of"
  Topic }o--o{ Topic : "related (TopicRelation)"
  User ||--o{ Resource : saves
  Resource ||--o{ ResourceProcessingJob : processed_by
  User ||--o{ Note : writes
  User ||--o{ LearningActivity : records
  LearningActivity }o--o{ Topic : "ActivityTopic"
  LearningActivity }o--o{ Resource : "ActivityResource"
  LearningActivity }o--o| Course : "about"
  LearningActivity }o--o| LearningSpace : "within"
  Course ||--o{ Assignment : has
  Course ||--o{ Assessment : has
  Assessment ||--o{ AssessmentResult : records
  User ||--o{ Task : plans
  User ||--o{ Skill : has
  User ||--o{ Project : builds
  Skill }o--o{ Project : "SkillEvidence"
  User ||--o{ AIConversation : has
  AIConversation ||--o{ AIMessage : contains
  User ||--o{ AIAction : "reviews"
```

## 3. Entities

Fields marked `?` are optional. All tables also have `id`, `createdAt`, `updatedAt`.

### Identity (Phase 1) — implemented in `prisma/migrations/*_init_identity`
| Entity | Key fields | Notes |
|---|---|---|
| **User** | `email` (unique), `name`, `emailVerified`, `image?` | Shape required by Better Auth. |
| **Session**, **Account**, **Verification** | Better Auth managed | `Account` stores the password hash for email/password login. |
| **Profile** | `userId` (unique), `displayName?`, `timezone` (default `UTC`), `educationLevel?`, `bio?`, `theme` (`SYSTEM`/`LIGHT`/`DARK`), `aiAutonomy` (`SUGGEST_ONLY`/`ASK_EACH_TIME`/`AUTO_LOW_RISK`), `aiEnabledAt?` (null = AI off, A1), `aiProvider?` (`ANTHROPIC`/`GEMINI`, the student's choice; null = server default, ADR-048), `aiEnabledProvider?` (whose terms they accepted when turning AI on; null with `aiEnabledAt` = Anthropic), `onboardedAt?` | 1:1 with User. Created on sign-up. `onboardedAt` = the student hid the "Set up your studies" card (O5); setup progress itself is computed, never stored. |

### Academic (Phase 2)

> **Implemented** in `prisma/migrations/*_academic_hub_terms_courses_assignments`: **Term**, **Course**, **Assignment**. For now a Term belongs directly to the user (no `academicYearId` yet, see ADR-013). `Term.startDate/endDate` are Postgres `DATE` columns; `Course.credits` and `Assignment.weight` are `DECIMAL(5,2)`. Assignment `status` is `NOT_STARTED`/`IN_PROGRESS`/`SUBMITTED`. Deleting a term sets its courses' `termId` to null; deleting a course deletes its assignments. Also implemented (`*_academic_hub_assessments_results`): **Assessment** (`kind`, `scheduledAt?`, `location?`, `weight?`) and **AssessmentResult** (one per assessment via unique `assessmentId`; `score?`, `maxScore?` as `DECIMAL(7,2)`, `grade?`, `feedback?`, `origin` from the new `Origin` enum, always `USER` when saved by the result service). Deleting an assessment deletes its result. Also implemented (`*_tasks`): **Task** (`kind` `TASK`/`STUDY_SESSION`/`EVENT`, `dueAt?` = due time for a to-do or start time otherwise, `durationMinutes?`, `completedAt?`, optional `courseId` with ON DELETE SET NULL). `remindAt` is not added yet (reminders, 2.8). The calendar has no table: `modules/calendar/service.ts` reads assignments, assessments, tasks and term dates for a range. Also implemented (`*_institutions_programs_years`, ADR-016): **Institution** (`name`, `shortName?`, `country?`, `website?`, `verified` default false; no `isUserEntered` column since every row is user-entered for now), **Program** (`institutionId`, `name`, `degreeType?`, `faculty?`, `department?`, `yearOfStudy?` = current year of study, `status` `ACTIVE`/`PAUSED`/`COMPLETED`/`WITHDRAWN`, `startDate?`, `expectedEndDate?`), **AcademicYear** (`programId`, `label`, `yearOfStudy?`, `startDate`, `endDate`), and `Term.academicYearId?` (ON DELETE SET NULL). Deleting an institution deletes its programs and years; terms and courses are kept. Also implemented (`*_reminders`, ADR-018): **Reminder** (`remindAt`, `dismissedAt?`, and exactly one of `assignmentId?` / `assessmentId?` / `taskId?`, enforced by the `reminder_exactly_one_target` CHECK constraint; deleting the item deletes its reminders). This replaces the planned `Task.remindAt` column.

| Entity | Key fields | Notes |
|---|---|---|
| **Institution** | `userId`, `name`, `country?`, `website?`, `isUserEntered` (default true), `verified` (default false) | `verified` can only be set by a future admin directory, never by the user. UI must not show "verified" for user-entered rows. |
| **Program** | `userId`, `institutionId`, `name`, `degreeType?`, `startDate?`, `endDate?`, `status` | |
| **AcademicYear** | `userId`, `programId`, `label` ("2026/27"), `startDate`, `endDate` | |
| **Term** | `userId`, `academicYearId`, `name`, `type` (`SEMESTER`/`TRIMESTER`/`QUARTER`/`OTHER`), `startDate`, `endDate` | The brief's "Semester" entity, generalised. |
| **Course** | `userId`, `termId?`, `title`, `code?`, `description?`, `credits?` (decimal), `status` (`PLANNED`/`ACTIVE`/`COMPLETED`/`DROPPED`) | `termId` optional so a course can exist before the hierarchy is filled in. |
| **Assignment** | `userId`, `courseId`, `title`, `description?`, `dueAt?`, `status`, `weight?` | |
| **Assessment** | `userId`, `courseId`, `title`, `kind` (`EXAM`/`QUIZ`/`PROJECT`/`OTHER`), `scheduledAt?` | |
| **AssessmentResult** | `userId`, `assessmentId`, `score?`, `maxScore?`, `grade?`, `feedback?`, `origin` | Must be user-entered; AI may never create one. |
| **Task** | `userId`, `title`, `dueAt?`, `completedAt?`, `courseId?`, `learningSpaceId?`, `kind` (`TASK`/`STUDY_SESSION`/`EVENT`), `remindAt?` | Calendar is a view over Tasks, Assignments and Assessments. |

### Onboarding, course history and fees (Phase 2C, approved)

> **Approved 2026-12-11, not built yet** (ADR-028 to ADR-033). Full reasons in [`ONBOARDING_AND_ACADEMIC_RECORDS.md` §5](ONBOARDING_AND_ACADEMIC_RECORDS.md#5-data-model-changes).

| Entity / change | Key fields | Notes |
|---|---|---|
| `Program.cohort?` | free text ("2023 batch", "Section B") | **Implemented** (`*_program_cohort`, O2). Used by Inbox matching (O4). |
| **CourseChange** | `userId`, `courseId`, `kind` (`ADDED`/`DROPPED`/`READDED`/`COMPLETED`/`STATUS_CHANGED`/`DETAILS_CHANGED`), `effectiveOn` DATE, `fromStatus?`, `toStatus?`, `details?` JSON, `note?` | **Implemented** (`*_course_history`, O3). Append-only; back-filled with one `ADDED` row per existing course (dated its `createdAt`) plus a `DROPPED`/`COMPLETED` row for courses already in that status (dated `updatedAt`, noted as approximate). Dropping never deletes linked records. |
| **InstitutionDirectoryEntry** | `slug` (unique), `name`, `shortName?`, `aliases[]`, `country`, `website?`, `source`, `active` | The only table without `userId`: public facts, read-only, upserted from a reviewed data file so it can grow. `Institution.directoryId?` points to it (SET NULL); the student's row stays their own and `verified` stays false. **Implemented** (`*_institution_directory`, O6); rows come from `npm run db:seed`. |
| `Institution.logoFileId?` | → `StoredFile` | Later (O9). |
| **FeeItem** | `userId`, `termId?`, `academicYearId?`, `label`, `kind`, `amount` DECIMAL(12,2), `currency` CHAR(3), `dueDate?` DATE, `note?` | **Implemented** (`*_fee_ledger`, O8a). Personal record only. CHECKs: amount > 0, currency `^[A-Z]{3}$`. Deleting a term or year keeps the fee (SET NULL). `academicYearId` exists but the form only offers a term so far. |
| **FeePayment** | `userId`, `feeItemId`, `kind` (`PAYMENT`/`DISCOUNT`/`REFUND`), `amount` > 0, `paidOn` DATE, `method?`, `reference?`, `note?` | **Implemented** (O8a). CHECK amount > 0; deleted with its fee. Balance and status are computed, never stored. No payment gateway. |
| **StoredFile** | `userId`, `storageKey` (unique), `originalName`, `mimeType` (detected), `sizeBytes`, `sha256` | **Implemented** (`*_file_storage_receipts`, O8b). Private file (ADR-033); reused by logos, Telegram files and the Library. CHECKs: size > 0, sha256 is 64 hex characters. The bytes live in file storage, not in the database. |
| **FeeReceipt** | `userId`, `feePaymentId`, `fileId` (unique) | **Implemented** (O8b). Up to 5 receipts per payment (checked in the service). Deleting the file row deletes the receipt (CASCADE); the service deletes file rows with their payment or fee, then the bytes. |
| **AnnouncementRelevanceChange** | `userId`, `announcementId`, `fromRelevance`, `toRelevance`, `trigger` (`COURSES_CHANGED`/`STUDIES_CHANGED`/`TERMS_CHANGED`), `reasons` JSON, `noticedAt?` | **Implemented** (`*_inbox_profile_matching`, O4). Append-only log explaining each automatic re-sort (ADR-032); `noticedAt` set by "Got it" on the Inbox note. |
| `Announcement.sourceRelevance?` JSON, `Announcement.unlinkedCourseIds[]` | | **Implemented** (O4). The source's own "this is yours" reason (Classroom) is kept so a re-sort gives the same answer; courses the student unlinked are never linked again automatically. |
| `Reminder.feeItemId?` | CHECK becomes "exactly one of four" | **Implemented** (O8a). Fee due-date reminders; deleted with the fee. |
| `FactName` + `FACULTY`, `COHORT`, `TERM` | | **Implemented** (O4). `INSTITUTION` was dropped from the plan: the student's own institution is matched from the text directly; other institutions can't be recognised until the directory exists (O6). |

### Academic Inbox (Phase 2B)

> **Implemented** in `*_academic_inbox` (I1): **SourceMessage** (immutable original; `kind` `MANUAL`; `contentHash` = sha256 of normalized text, indexed with `userId` for duplicate checks), **Announcement** (`category`/`categorySetBy`, `relevance`/`relevanceSetBy`, `relevanceReasons` JSON, `publishedAt` as UTC-midnight date, `readAt?`, `savedAt?`), **AnnouncementFact** (`name`, `value`, `provenance` `STATED`/`INFERRED`/`USER`, `evidence?`, `extractor`), **AnnouncementCourse** (unique `(announcementId, courseId)`, `reason`, `setBy`; deleting a course removes the link). Deleting an announcement deletes its messages, facts and links. Added in `*_telegram_forwarding` (I3): `SourceMessage.externalId` (unique with `userId` + `kind`) and `attachments` (JSON list of name/type/size; files not stored), **TelegramLink** (`userId` unique, `telegramUserId` unique, `username?`) and **TelegramLinkCode** (`userId` unique, `codeHash` unique = sha256 of the one-time code, `expiresAt`). Added in `*_telegram_files` and `*_telegram_file_text` (O8c): **SourceFile** (`userId`, `sourceMessageId` CASCADE, `position` = index in `attachments`, unique per message, `status` `PENDING`/`SAVED`/`TOO_LARGE`/`UNSUPPORTED`/`FAILED`, `fileId?` → `StoredFile` (SET NULL, unique), `textStatus` `NOT_READ`/`READ`/`NO_TEXT`/`FAILED`, `extractedText?` ≤ 20,000 characters) and `RelevanceTrigger.FILE_READ`. Deleting an announcement deletes its stored files too. The Telegram file id is used once to download and never stored. The rest below is still planned.

Full table list, fields and reasons are in [`ACADEMIC_INBOX.md` §5](ACADEMIC_INBOX.md#5-proposed-data-model). Summary: **SourceConnection** (a connected account/link, encrypted credentials, status, last sync), **ConnectedSource** (a channel/folder/course inside it, included or not), **SourceMessage** (the immutable original, unique per source + external ID), **Announcement** (the inbox item; relevance `RELEVANT`/`NOT_RELEVANT`/`NEEDS_REVIEW` with reasons, read/saved), **AnnouncementField** (one extracted fact with provenance `STATED`/`INFERRED`/`USER` and evidence quote), **AnnouncementCourse**, **AnnouncementAttachment** (sha256 dedup, optional `resourceId`), **TelegramLink**, plus the shared **Job** table (ADR-021). Google Classroom uses **GoogleConnection** (one per user, encrypted refresh token), **GoogleOAuthState** (one-time, hashed state + encrypted PKCE verifier) and **ClassroomCourse** (included flag, optional link to a Course) (I9, ADR-027). Moodle calendar links are stored in **CalendarFeed** (built in I6, ADR-026: encrypted link, keyed hash for duplicates, site label, last check and error). Suggestions are stored in **SuggestedAction** (built in I4, ADR-025; generalised for AI in A3, ADR-044: `kind` incl. `CREATE_TOPIC`/`LINK_RESOURCE_TOPIC`/`LINK_ACTIVITY_TOPIC`, `payload` with evidence, `proposedBy` `rules@1`/`ai`, source `announcementId`/`resourceId`/`learningSpaceId`/`courseId`, `riskLevel` `LOW` (links only, CHECK) / `NORMAL`, `status` `PROPOSED`/`ACCEPTED`/`DISMISSED`/`FAILED`/`UNDONE`, `autoRun` (only `LOW`, CHECK), `executedAt`, `undoneAt`, `error`, `resultType`/`resultId`). Every table has `userId` (ADR-020).

### Learning (Phase 3–4)
| Entity | Key fields | Notes |
|---|---|---|
| **LearningSpace** | `userId`, `title`, `description?`, `icon`, `color`, `archivedAt?` | **Implemented** (`*_learning_spaces_goals`, L1). `icon`/`color` are names from fixed lists in `src/lib/learning-spaces.ts` (ADR-036). Unique `(userId, title)`, also checked case-insensitively in the service. Archived = `archivedAt` set (no separate status). CHECK: title not blank. |
| **SpaceCourse** | `userId`, `learningSpaceId`, `courseId` | **Implemented** (`*_learning_course_links`, L3). Unique `(learningSpaceId, courseId)`; both sides checked to belong to the user in one transaction; deleting either side removes the link. |
| **LearningGoal** | `userId`, `learningSpaceId`, `title`, `targetDate?` (date), `status` (`OPEN`/`DONE`/`DROPPED`), `completedAt?` | **Implemented** (L1). Belongs to one space for now (deleted with it); course goals can come with L3. CHECK: `completedAt` is set exactly when `status = DONE`; title not blank. |
| **Topic** | `userId`, `name`, `parentId?`, `learningSpaceId?`, `courseId?`, `understanding` (`ENCOUNTERED`/`STUDYING`/`PRACTICED`/`DEMONSTRATED`/`NEEDS_REVIEW`), `understandingUpdatedAt`, `origin` | **Implemented** (`*_learning_topics`, L2). `courseId?` added in L3: a topic belongs to exactly one space or course (CHECK `num_nonnulls(learningSpaceId, courseId) = 1`); deleting the course deletes its topics. Unique per owner and parent, ignoring case and outer spaces: expression index `(COALESCE(learningSpaceId,''), COALESCE(courseId,''), COALESCE(parentId,''), lower(btrim(name)))` written by hand in the migration (Prisma ignores it, checked with an empty `migrate dev` diff). The app allows one level of subtopics; the column allows more. CHECKs: name not blank, not its own parent. Deleting a topic deletes its subtopics. |
| **TopicRelation** | `fromTopicId`, `toTopicId`, `kind` (`RELATED`/`PREREQUISITE`), `origin` | |
| **Resource** | `userId`, `type` (`LINK`/`YOUTUBE`/`BOOK`/`COURSE`/`NOTE`/`FILE`/`OTHER`), `title`, `url?`, `domain?`, `youtubeId?`, `author?`, `description?`, `fileId?` (unique → `StoredFile`, cascade), `textStatus?` (`READING`/`READ`/`NO_TEXT`/`FAILED`/`NOT_READ`), `extractedText?`, `textUpdatedAt?`, `sourceFileId?` (unique → `SourceFile`, set null) | **Implemented** (`*_library_entries`, L4; `*_library_files`, L5). `domain` derived from `url` on save; tiles are built from stored fields only (ADR-037). CHECKs: title not blank, `url` starts with http(s)://, `youtubeId` only on YOUTUBE and 11 safe characters; FILE ⇔ `fileId` and `textStatus` set; FILE has no `url`; `extractedText` only when READ (ADR-038). For `NOTE`, `description` holds the note as Markdown, ≤ 50,000 characters, checked in the app (H4, ADR-040). `aiSummary` in Phase 5. |
| **ResourceLink** | `userId`, `resourceId`, one of `courseId?` / `learningSpaceId?` / `topicId?` | **Implemented** (L4). CHECK exactly one target; unique per resource + target (three Prisma uniques, NULLs never clash); targets checked to be the user's in the same transaction; deleting either side removes the link. |
| **ResourceProcessingJob** | `userId`, `resourceId`, `kind` (`EXTRACT`/`SUMMARIZE`), `status`, `attempts`, `error?`, `startedAt?`, `finishedAt?` | Not built: L5 keeps the reading status on `Resource` and runs it with `after()` (ADR-038). Comes with a job queue (ADR-021) when AI summaries need retries. |
| **Note** | — | **Not built, by decision**: notes stay Library `NOTE` entries and get Markdown in H4 (owner's decision 3, `LEARNING_HISTORY.md` §7). |
| **LearningActivity** | `userId`, `type` (`STUDIED`/`WATCHED`/`READ`/`ATTENDED`/`PRACTICED`/`CREATED`/`REVIEWED`/`QUESTIONED`/`ASSESSED`), `title`, `description?`, `occurredAt`, `hasTime`, `durationMinutes?`, `courseId?` (SET NULL), `learningSpaceId?` (SET NULL), `learned?`, `practiced?`, `confusedBy?`, `nextSteps?`, `origin` | **Implemented** (`*_journal_entries`, H1; ADR-039). A date without a time is stored at noon in the student's time zone (`hasTime` = false). CHECKs: title not blank, duration 1–1440. Deleting a course or space keeps the entry. `questionResolvedAt?`, `questionAnswer?` (H6; CHECKs: resolved only with `confusedBy`, answer only when resolved), `continuesId?` (self-reference SET NULL, H6; CHECK not itself). Search index `learning_activity_search_idx` (GIN over `cp_activity_search(...)`, H5, ADR-041); `resource_search_idx` and `topic_search_idx` likewise. `origin=AI` entries can't exist unconfirmed (AI-4, Phase 5). |
| **ActivityTopic**, **ActivityResource** | `userId`, `activityId`, `topicId` / `resourceId` | **Implemented** (H1). Unique per pair; both sides checked to be the user's in the same transaction; deleting either side removes only the link. |
| **TopicUnderstandingChange** | `userId`, `topicId` (CASCADE), `from?`, `to`, `activityId?` (SET NULL), `changedAt` | **Implemented** (H1, ADR-039). Append-only. First row per topic has `from` = null (level at creation; topics that existed before H1 were back-filled with their level dated `understandingUpdatedAt`). CHECK `from <> to`. |
| **ActivityEvidence** | — | **Not built, by decision**: evidence is a Library resource linked through `ActivityResource`; uploads from the entry form go to the Library first (owner's decision 7). |

### Skills (Phase 4+ / post-MVP polish)
| Entity | Key fields |
|---|---|
| **Skill** | `userId`, `name`, `description?`, `level?` (derived from evidence count/types, never AI-assigned) |
| **SkillTopic** | join |
| **Project** | `userId`, `title`, `description?`, `url?`, `repoUrl?`, `learningSpaceId?`, `courseId?`, `startedAt?`, `completedAt?` |
| **SkillEvidence** | `skillId`, `projectId?`, `activityId?`, `resourceId?`, `note?` |
| **Achievement** | `userId`, `title`, `issuer?`, `issuedAt?`, `credentialUrl?`, `resourceId?` |

### AI (Phase 5)
| Entity | Key fields | Notes |
|---|---|---|
| **AIRequest** (built, A1) | `userId`, `feature` (`CONNECTION_CHECK`, `RESOURCE_SUMMARY` (A2), `TOPIC_SUGGESTION` and `TOPIC_MATCH` (A4), `ASSISTANT` (A5, one row per round)), `provider`, `model`, `answeredBy?`, `status` (`PENDING`/`SUCCEEDED`/`REFUSED`/`TRUNCATED`/`FAILED`), `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `costMicros`, `errorCode?`, `durationMs?`, `finishedAt?` | Usage log without content (ADR-042). Indexes `(userId, createdAt)` for the daily limit and Settings, `(createdAt)` for the monthly budget. `Profile.aiEnabledAt` (null = AI off) is the per-student switch. |
| **AIConversation** (built, A5) | `userId`, `title` (the first question, shortened), `createdAt`, `updatedAt` | One "Ask my history" conversation (ADR-046). Index `(userId, updatedAt)`. Deleted with the account. |
| **AIMessage** (built, A5) | `userId`, `conversationId` (cascade), `role` (`USER`/`ASSISTANT`), `content`, `citations` (JSON list of `{n, type: entry/resource/topic, id, title}`, only records the tools returned), `status?` (`ANSWERED`/`NOT_FOUND`), `model?` | A question or a checked answer. CHECK `ai_message_status_check`: a question has no status, an answer has one. `SuggestedAction.aiMessageId` (SET NULL) links proposals made with an answer. |
| **ResourceSummary** (built, A2) | `userId`, `resourceId` (unique, cascade), `summary`, `keyPoints` (JSON `[{point, quote}]`, quotes checked), `droppedPoints`, `sourceHash`, `partial`, `model`, `createdAt` | AI-written, always labelled; separate from `Resource` so AI text never mixes with the student's fields (ADR-043). |
| **AIConversation** | `userId`, `title?`, `contextType?`, `contextId?` | |
| **AIMessage** | `conversationId`, `role` (`USER`/`ASSISTANT`/`TOOL`), `content`, `citations` (JSON: list of `{type, id}`), `model?`, `tokensIn?`, `tokensOut?` | |
| **AIAction** (replaced: proposals extend `SuggestedAction`, owner's decision 3 in `AI_FOUNDATION.md`) | `userId`, `conversationId?`, `kind` (e.g. `LINK_TOPIC`, `CREATE_NOTE_DRAFT`, `DELETE_RECORD`), `payload` (JSON), `status` (`PROPOSED`/`APPROVED`/`REJECTED`/`EXECUTED`/`FAILED`), `riskLevel` (`LOW`/`HIGH`), `decidedAt?`, `executedAt?`, `error?` | Audit trail of everything AI proposed and what the user decided. |

## 4. Indexes

| Table | Index | Why |
|---|---|---|
| All private tables | `(userId)` | Every query filters by owner. |
| LearningActivity | `(userId, occurredAt DESC)` | Timeline. |
| LearningActivity | `(userId, courseId)`, `(userId, learningSpaceId)` | Filters. |
| ActivityTopic | `(topicId)` | Topic-based history. |
| Task | `(userId, dueAt)` | Upcoming tasks. |
| Assignment / Assessment | `(userId, dueAt)` / `(userId, scheduledAt)` | Dashboard deadlines. |
| Topic | unique `(COALESCE(learningSpaceId,''), COALESCE(courseId,''), COALESCE(parentId,''), lower(btrim(name)))` | Prevents duplicates, case-insensitive. |
| Resource, Note, LearningActivity | GIN full-text index on a generated `tsvector` (via SQL migration) | Search (HIST-3). |
| SuggestedAction | `(userId, status)` | Pending suggestions list and nav count (replaces the planned AIAction index). |

## 5. Ownership and privacy rules

- Services always query with `userId` from the session, never from the request body.
- When linking A→B (e.g. activity→topic), the service verifies **both** belong to the user inside the same transaction.
- Account deletion: `onDelete: Cascade` from User; files in object storage are deleted by a cleanup job keyed on `storageKey`.
- Export: a service walks every user-owned table and produces JSON (AUTH-5).
- AI requests send only the records needed for that request; conversation logs belong to the user and are deleted with the account.
- Later (Phase 6): consider Postgres Row-Level Security as a second safety net.

## 6. Migrations

`prisma migrate dev` in development creates SQL files in `prisma/migrations/`, committed to git. Production uses `prisma migrate deploy`. Never edit an applied migration; add a new one.
