# System Architecture — CoursePilot

> Status: layers, authentication and theming are **implemented** (Phase 1). Storage is built (ADR-033); the AI service layer is built (Phase 5 A1, ADR-042); background jobs are **Planned**. See `DEVELOPMENT_ROADMAP.md` for what is built.

## 1. Style: modular monolith

One Next.js application, one Postgres database, deployed as one unit. Inside it, code is split into **modules** by business area (academic, learning, library, journal, ai, ...). Each module owns its data access and rules.

**Why:** a single student developer needs something easy to run, debug and deploy. Microservices would add networking, deployment and consistency problems with no benefit at this scale. Clear module boundaries keep the option open to split later.

## 2. High-level view

```mermaid
flowchart LR
  Browser["Browser (React UI)"] -->|HTTP| Next["Next.js App Router<br/>(Server Components, Server Actions, Route Handlers)"]
  Next --> Auth["Better Auth<br/>(sessions)"]
  Next --> Services["Module services<br/>(business rules + ownership checks)"]
  Services --> Prisma["Prisma ORM"]
  Prisma --> PG[("PostgreSQL")]
  Auth --> Prisma
  Services --> Storage[("Object storage<br/>S3-compatible")]
  Services --> AIL["AI service layer<br/>(provider-independent)"]
  AIL --> LLM["LLM provider API"]
  Services --> Jobs["Background jobs<br/>(resource processing)"]
  Jobs --> Prisma
  Jobs --> Storage
  Jobs --> AIL
```

## 3. Application layers

Each request flows top to bottom. A layer may only call the layer below it.

| Layer | Location | Responsibility | May NOT |
|---|---|---|---|
| UI | `src/app/**` pages, `src/components/**` | Render data, collect input, show errors and empty states. | Touch Prisma or secrets. |
| Entry points | Server Actions in `src/modules/*/actions.ts`, Route Handlers in `src/app/api/**` | Authenticate, parse + validate input with Zod, call a service, map errors to responses. | Contain business rules. |
| Services | `src/modules/*/service.ts` | Business rules, ownership checks, transactions. Take a `userId` explicitly. | Read cookies/headers or render UI. |
| Data access | `src/server/db.ts` (Prisma client) used by services | Queries. Every query on private data filters by `userId`. | Be imported in client components. |
| Infrastructure | `src/server/*` (auth, storage, ai, env) | Wrappers around external services, configured from validated env vars. | Leak provider-specific types into modules. |

Files that must never reach the browser import `server-only` so the build fails if a client component imports them.

### Planned folder layout

```
src/
  app/                 # routes only (thin)
    (marketing)/       # public pages: landing, privacy, terms
    (auth)/            # sign-in, sign-up
    (app)/             # signed-in area with sidebar shell
      dashboard/ academic/ learn/ library/ journal/ history/ (redirects to journal) tasks/ settings/ …
    api/auth/[...all]/ # Better Auth handler
  components/
    ui/                # buttons, cards, inputs (design system)
    layout/            # app shell, sidebar, header
  modules/
    <module>/
      schema.ts        # Zod input schemas
      service.ts       # business logic (server-only)
      actions.ts       # server actions ("use server")
      *.test.ts
  server/
    db.ts env.ts auth.ts session.ts storage.ts ai/
  lib/                 # small pure helpers safe for client and server
prisma/
  schema.prisma
  migrations/
```

## 4. Data flow examples

### Recording a learning activity

```mermaid
sequenceDiagram
  participant U as User
  participant F as Form (client)
  participant A as Server Action
  participant S as journal service
  participant DB as Postgres
  U->>F: Fill in activity, submit
  F->>A: FormData
  A->>A: requireUser() from session
  A->>A: Zod validate
  A->>S: createActivity(userId, input)
  S->>DB: verify linked course/topics/resources belong to userId
  S->>DB: insert activity + link rows (transaction)
  S-->>A: activity
  A-->>F: success or field errors
  A->>A: revalidatePath('/journal')
```

### Ownership rule (applies everywhere)
A service never trusts an ID from the client. It loads records with `where: { id, userId }`. If nothing is found, it responds "not found" (not "forbidden"), so it does not reveal that another user's record exists.

## 5. Authentication

**Better Auth** with email + password, storing users, sessions and accounts in our own Postgres through its Prisma adapter (see ADR-003). Sessions are HTTP-only cookies.

- `src/server/auth.ts` configures Better Auth.
- `src/app/api/auth/[...all]/route.ts` exposes its endpoints.
- `requireUser()` in `src/server/session.ts` is called by every protected page and action. It redirects or throws if there is no session.
- The `(app)` layout and every protected page call `requireUser()`; Next.js layouts do not re-run on every client navigation, so the page-level check is the one that counts.
- No `proxy.ts` yet (Next 16's name for middleware). It would only be a UX shortcut, never the security check, and it isn't needed so far.

## 6. File storage

Uploaded files go to S3-compatible object storage (e.g. Cloudflare R2, Supabase Storage, AWS S3) behind `src/server/storage.ts`. The database stores only the object key, size, MIME type and checksum. Downloads use short-lived signed URLs, checked against ownership first. During local development a filesystem adapter can stand in.

## 7. AI architecture (Phase 5)

```mermaid
flowchart TB
  Feature["Feature code<br/>(summarize, suggest topics, ask history)"] --> AIS["AIService interface"]
  AIS --> Prov["Provider adapter<br/>(e.g. Anthropic, OpenAI)"]
  AIS --> Ret["Retrieval<br/>(Postgres full-text first, pgvector later)"]
  AIS --> Log["AIConversation / AIMessage logging"]
  Feature --> Act["SuggestedAction proposals"]
  Act -->|user approves| Exec["Action executor<br/>(calls normal module services)"]
```

Built in A1 (ADR-042): `src/server/ai/` holds the provider-independent types, the Anthropic adapter, the Gemini adapter (ADR-048) and a scripted adapter; `src/modules/ai/service.ts` holds `runAI`, the single entry point that checks (configured → student turned AI on → daily limit → monthly budget), logs each request in `AIRequest` without its content, and records tokens and estimated cost. Retrieval, conversations and proposals arrive in A3–A5 (`AI_FOUNDATION.md`); proposals reuse `SuggestedAction` instead of a separate `AIAction` table (owner's decision 3).

Rules:
- Features depend on an `AIService` interface, not a vendor SDK. Swapping providers is a config change.
- **Agent actions are proposals.** The AI writes `SuggestedAction` rows with status `PROPOSED` through `proposeSuggestions` (A3, ADR-044; only add-only kinds exist). Nothing changes until the user approves; then the executor calls the same services a human would use, so ownership checks still apply.
- AI-generated content is stored with `origin = AI` (or `suggested` flags) so the UI can label it.
- Answers cite records: retrieval returns record IDs and the UI links to them.
- The AI is told when content was not accessible (e.g. no transcript) and must say so.
- Autonomy setting per user: `SUGGEST_ONLY` (default), `ASK_EACH_TIME`, `AUTO_LOW_RISK`. Deletes and academic-record changes always require approval regardless.

## 8. Background processing

Resource processing (text extraction, summaries) can be slow. MVP plan: a `ResourceProcessingJob` table polled by a small worker (or a hosted queue like Inngest/QStash if deploying serverless). Chosen when Phase 3 starts; recorded as an ADR then.

## 8b. Academic Inbox connectors (Phase 2B, proposed)

Connectors (`src/modules/inbox/connectors/<kind>`) fetch from a source and hand normalized messages to the ingest service; extraction, matching and suggestions are separate layers (ADR-022). Webhooks (Telegram) and OAuth callbacks are Route Handlers under `src/app/api/` (ADR-004 already allows this); everything slow runs as `Job`s (ADR-021). Credentials are encrypted at rest (ADR-023). Details: `ACADEMIC_INBOX.md`.

## 9. External services

| Service | Purpose | Phase | Status |
|---|---|---|---|
| PostgreSQL (local Docker in dev; Neon/Supabase/Railway in prod) | Primary database | 1 | Planned |
| Better Auth (library, runs in-app) | Authentication | 1 | Planned |
| S3-compatible storage | Uploaded files | 3 | Planned |
| LLM provider (Anthropic Claude, `AI_PROVIDER=anthropic`) | AI features | 5 | Adapter built (A1); needs an API key and `AI_MONTHLY_BUDGET_USD` to run |
| LLM provider (Google Gemini, `AI_PROVIDER=gemini` or chosen in Settings) | AI features | 5 | Adapter built (ADR-048); needs `GEMINI_API_KEY` and `AI_MONTHLY_BUDGET_USD`; free tier = made-up data only |
| Email provider (Resend or similar) | Password reset, reminders | 1/2 | Planned |
| Hosting (Vercel or similar) | Deployment | 6 | Planned |
| Telegram Bot API | Inbox: forward-to-bot (webhook `/api/telegram/webhook`, `TELEGRAM_SETUP.md`); later admin-added bots | 2B | Forwarding done (needs a bot token to run) |
| Inbound email provider | Inbox: private forwarding address | 2B | Proposed |
| Microsoft Graph, Gmail API, Google Classroom API, Moodle web services | Inbox: OAuth / token connectors | 2B (late) | Proposed |

## 10. Cross-cutting concerns

- **Validation:** Zod schemas in each module, shared by server and forms.
- **Errors:** services throw typed errors (`NotFoundError`, `ValidationError`, `ForbiddenError`); actions convert them into user-friendly messages. Unexpected errors are logged and shown as a generic failure, never as success.
- **Env vars:** validated at startup in `src/server/env.ts`; the app refuses to start with missing required values.
- **Theming:** design tokens are CSS variables in `globals.css`, exposed to Tailwind as `bg-card`, `text-muted-foreground`, `bg-primary`, `border-border`, etc. (shadcn/ui naming, see ADR-012). The signed-in shell sets `data-theme` from the user's saved preference; public pages follow the device setting.
