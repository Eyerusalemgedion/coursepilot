# API Documentation — CoursePilot

> Status: auth endpoints, auth actions and `updateProfileAction` are **Done**; the rest is **Planned**. This file lists only interfaces that exist or are about to be built; each entry is marked. Update it in the same commit that adds or changes an endpoint/action.

## How the app talks to the server

CoursePilot mostly uses **Server Actions** (functions marked `"use server"` that forms call directly) instead of a REST API. They run on the server, so they can check the session and talk to the database safely. **Route Handlers** (`src/app/api/**/route.ts`) are used only where a URL endpoint is required: the auth library's endpoints, file upload/download, and future webhooks.

### Conventions for every Server Action
- First line: `const user = await requireUser()` — throws/redirects if not signed in.
- Input parsed with a Zod schema. Invalid input returns `{ ok: false, fieldErrors }`.
- Returns a result object, never throws to the client for expected failures:

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
```

- Foreign or unknown IDs → `{ ok: false, error: "Not found" }`.
- After a successful write, revalidates the affected paths.

## Authentication endpoints (Phase 1, provided by Better Auth) — Done

Mounted at `/api/auth/*` by `src/app/api/auth/[...all]/route.ts`. Main ones used:

| Method | Path | Purpose | Body |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | Create account | `{ name, email, password }` |
| POST | `/api/auth/sign-in/email` | Sign in | `{ email, password }` |
| POST | `/api/auth/sign-out` | Sign out | — |
| GET | `/api/auth/get-session` | Current session | — |

Sessions are HTTP-only, `SameSite=Lax`, `Secure` in production. See the Better Auth docs for the full list.

## Server Actions

| Module | Action | Input | Output | Phase | Status |
|---|---|---|---|---|---|
| auth | `signUp(prev, formData)` | `name, email, password` | redirect to `/dashboard`, or error + echoed `values` | 1 | Done |
| auth | `signIn(prev, formData)` | `email, password` | redirect, or "Incorrect email or password." | 1 | Done |
| auth | `signOut()` | — | redirect to `/sign-in` | 1 | Done |
| profile | `updateProfileAction(prev, formData)` | `displayName, timezone, educationLevel, bio, theme, aiAutonomy` (see `modules/profile/schema.ts`) | `{ ok: true }` | 1 | Done |
| terms | `saveTermAction(prev, formData)` | `id?` (edit), `name, type, startDate, endDate` (`YYYY-MM-DD`; see `modules/terms/schema.ts`) | create: `{ ok: true }`; edit: redirect to `/academic` | 2 | Done |
| terms | `deleteTermAction(formData)` | `id` | redirect to `/academic`; the term's courses are kept with no term | 2 | Done |
| courses | `saveCourseAction(prev, formData)` | `id?`, `title, code, description, credits, status, termId` (`modules/courses/schema.ts`) | redirect to the course page, or error + echoed `values` | 2 | Done |
| courses | `deleteCourseAction(formData)` | `id` | redirect to `/academic`; deletes the course's assignments | 2 | Done |
| assignments | `saveAssignmentAction(prev, formData)` | `id?`, `courseId, title, description, dueAt` (`YYYY-MM-DDTHH:mm` in the profile time zone), `status, weight` | create: `{ ok: true }`; edit: redirect to the course | 2 | Done |
| assignments | `setAssignmentStatusAction(formData)`, `deleteAssignmentAction(formData)` | `id`, `status` / `returnTo` (must start with `/academic`) | redirect to `returnTo` | 2 | Done |
| assessments | `saveAssessmentAction(prev, formData)` | `id?`, `courseId, title, kind, scheduledAt` (local time), `location, weight` (`modules/assessments/schema.ts`) | create: `{ ok: true }`; edit: redirect to the course | 2 | Done |
| assessments | `deleteAssessmentAction(formData)` | `id` | redirect to the course; deletes its result | 2 | Done |
| assessments | `saveResultAction(prev, formData)` | `assessmentId, score, maxScore, grade, feedback` (score needs "out of"; score or grade required) | `{ ok: true }` (creates or replaces the result) | 2 | Done |
| assessments | `deleteResultAction(formData)` | `assessmentId` | redirect to the assessment page | 2 | Done |
| studies | `saveInstitutionAction`, `saveProgramAction`, `saveAcademicYearAction` (prev, formData) | see `modules/studies/schema.ts`; `id?` for edit; website must be http(s) | redirect to `/academic/studies`, or error + echoed `values` | 2 | Done |
| studies | `deleteInstitutionAction`, `deleteProgramAction`, `deleteAcademicYearAction` (formData) | `id` | redirect to `/academic/studies` | 2 | Done |
| studies | `getAcademicProfile(userId)` (service, not an action) | — | active programs (institution, faculty, department, yearOfStudy) + active courses | 2 | Done |
| tasks | `saveTaskAction(prev, formData)` | `id?`, `title, notes, kind, dueAt` (local time), `durationMinutes, courseId` (`modules/tasks/schema.ts`; sessions/events need `dueAt`) | create: `{ ok: true }`; edit: redirect to `/tasks` | 2 | Done |
| tasks | `setTaskDoneAction(formData)`, `deleteTaskAction(formData)` | `id`, `done` (`"true"`/`"false"`) / `returnTo` (must start with `/tasks` or `/dashboard`) | redirect to `returnTo` | 2 | Done |
| reminders | `createReminderAction(prev, formData)` | `targetType` (`assignment`/`assessment`/`task`), `targetId`, `when` (`1h`/`1d`/`3d`/`1w`/`custom`), `customAt` (local time, for `custom`) | `{ ok: true }`; errors for not found, no date, time in the past | 2 | Done |
| reminders | `dismissReminderAction`, `snoozeReminderAction` (`snooze` = `1h`/`1d`), `deleteReminderAction` (formData) | `id`, `returnTo` (app paths only) | redirect to `returnTo` | 2 | Done |
| learn | `createSpace`, `createGoal`, `createTopic` … | | | 3 | Planned |
| library | `createResource`, `updateResource`, `linkResource` | | `Resource` | 3 | Planned |
| library | `saveResourceAction(prev, formData)` (H4 addition) | as before, plus `activityId?` (new entries only): attach the new entry to that journal entry, checked to be the student's in the same transaction. NOTE `description` is Markdown, ≤ 50,000 characters (others ≤ 5,000) | redirect to `/journal/[activityId]` when given | 4 | Done (H4) |
| journal | `saveActivityAction(prev, formData)` | `id?`, `type, title, description, date` (YYYY-MM-DD, not in the future in the student's zone), `time?` (HH:MM), `durationMinutes?` (1–1440), `courseId?`, `learningSpaceId?`, `learned, practiced, confusedBy, nextSteps`, repeated `topicId` and `resourceId`, `understanding:<topicId>` (new level, linked topics only), `evidence` (optional file, saved to the Library first) (`modules/journal/schema.ts`) | redirect to `/journal/[id]`; errors echo the typed values | 4 | Done (H1) |
| journal | `deleteActivityAction(formData)` | `id` | redirect to `/journal` | 4 | Done (H1) |
| journal | `resolveQuestionAction(prev, formData)` | `id`, `answer?` (≤ 4,000) | stays on the page; only entries with "What confused me" (`modules/journal/questions.ts`) | 4 | Done (H6) |
| journal | `reopenQuestionAction(formData)` | `id` | stays on the page; clears the answer | 4 | Done (H6) |
| journal | `saveActivityAction` (H6 addition) | `continuesId?` (new entries only; must be the student's entry) | | 4 | Done (H6) |
| journal | Search page `GET /journal/search` (a page, not an action) | `q` (≤ 200 characters; up to 8 words used), plus the timeline filters `type, course, space, topic, from, to` | journal entries, Library entries and topics matching every word as a prefix, ranked (`modules/journal/search.ts`, ADR-041) | 4 | Done (H5) |
| ai | `setAIEnabledAction(prev, formData)` | `ai` = `on`/`off` | `{ ok }`; turns AI on or off for the signed-in student only | 5 | Done (A1) |
| ai | `setAIProviderAction(prev, formData)` | `provider` = `anthropic`/`gemini` | `{ ok, data: message }`; saves the signed-in student's provider if this server offers it; a change turns AI off until they turn it on again for the new provider | 5 | Done (ADR-048) |
| ai | `checkAIAction()` | — | `{ ok, data: message }`: one tiny request through `runAI` (`CONNECTION_CHECK`), logged and counted like any other; errors are the plain messages in `modules/ai/schema.ts` | 5 | Done (A1) |
| summaries | `summaryAction(prev, formData)` | `id` (Library entry), `intent` = `summarize` (default) / `delete` | `{ ok, data: message }`; summarize runs `summarizeResource` (`modules/summaries/service.ts`, ADR-043): only the student's own note or read file, through `runAI`, saved only with checked quotes | 5 | Done (A2) |
| suggestions | `decideSuggestionAction(prev, formData)` | `id`, `intent` = `accept` / `dismiss`, optional `name` (topic), optional `returnTo` (a space, course or Library entry page, A4, or an assistant conversation, A5) | Success redirects to `/suggestions?done=accepted|dismissed`; failure returns `{ ok: false, error, fieldErrors? }`. Runs `acceptSuggestion` / `dismissSuggestions` (`modules/suggestions/service.ts`, ADR-044): only the student's own AI suggestions, executed through the normal services | 5 | Done (A3) |
| suggestions | `batchSuggestionsAction(prev, formData)` | `ids[]` (1–100), `intent` = `accept` / `dismiss` | Redirects with the counts (`accepted`, `failed`, `review`, or `dismissed`); Inbox suggestions are never batch-accepted | 5 | Done (A3) |
| suggestions | `undoSuggestionAction(prev, formData)` | `id` | `{ ok, data: message }`; removes only the link that suggestion added | 5 | Done (A3) |
| suggestions | `proposeSuggestions(userId, proposals, source)` (service, for AI features) | proposals checked by `ProposalSchema` | `{ created, autoRun, skipped }`; drops invalid, foreign and no-op proposals; auto-runs links only with "Auto for low-risk" and AI on | 5 | Done (A3; called by A4 and A5, whose `source.aiMessageId` must be the student's own answer) |
| topic-suggestions | `suggestTopicsAction(prev, formData)` | `kind` = `space` / `course`, `id` | `{ ok, data: message }`; runs `suggestTopics` (ADR-045): only the student's own space or course, through `runAI` (`TOPIC_SUGGESTION`), quotes checked, results proposed via `proposeSuggestions` | 5 | Done (A4) |
| topic-suggestions | `suggestTopicLinksAction(prev, formData)` | `id` (Library entry) | `{ ok, data: message }`; runs `suggestTopicLinks` (`TOPIC_MATCH`): matches against the student's own topics only | 5 | Done (A4) |
| assistant | `askAction(prev, formData)` | `question` (1–1,000 characters), optional `conversationId` | Success redirects to `/assistant/<id>#m-<answerId>`; failure returns `{ ok: false, error, fieldErrors?, values }`. Runs `askAssistant` (ADR-046): only the student's own conversation and records, up to 4 `runAI` rounds (`ASSISTANT`), citations checked | 5 | Done (A5) |
| assistant | `deleteConversationAction(formData)` | `id` | Deletes the student's own conversation and its messages, redirects to `/assistant?deleted=1` | 5 | Done (A5) |
| ai | `askAssistant`, `decideAction` | | | 5 | Planned |
| account | `exportData`, `deleteAccount` | | | 6 | Planned |

## Route Handlers (planned)

| Method | Path | Purpose | Phase |
|---|---|---|---|
| POST | `/api/uploads` | Get a signed upload URL after ownership + size/type checks | 3 |
| GET | `/api/resources/[id]/download` | Redirect to a short-lived signed URL if the user owns it | 3 |
| GET | `/api/export` | Stream the user's JSON export | 6 |

## Error codes used in responses

| Error | Meaning | HTTP (route handlers) |
|---|---|---|
| `Unauthorized` | No session | 401 |
| `Not found` | Missing or not owned | 404 |
| `Validation failed` | Bad input (with `fieldErrors`) | 400 |
| `Something went wrong` | Unexpected; logged server-side | 500 |
