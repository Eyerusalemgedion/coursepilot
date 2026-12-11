# CoursePilot

**Your learning, organized. Your progress, remembered.**

CoursePilot is a Personal Learning Management System for students and lifelong learners. It brings together formal education (institutions, courses, deadlines) and independent learning (Learning Spaces, resources, notes) into one persistent, searchable record of what you have learned, with AI assistance that always asks before changing your data.

> **Project status: early development.** Phase 1 (foundation) works: you can create an account, sign in and out, edit your profile and preferences, and see the dashboard layout with empty states. The modules below are **planned, not built yet**. See [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md) for exact status.

## Planned features

- **Academic Hub:** institutions, programs, terms, courses, assignments, exams, calendar.
- **Independent Learning Hub:** Learning Spaces with goals and topics.
- **Learning Library:** save files, links, videos, books and notes in one place.
- **Learning Journal:** record what you studied, practiced, and what confused you.
- **Learning History:** timeline and topic-based views, search and filters.
- **Knowledge Base:** linked notes and topics with understanding status.
- **Tasks and Calendar**, **Skills and Projects** backed by evidence.
- **AI layer:** summaries, explanations, topic suggestions and an assistant that cites your records; agent actions need your approval.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL 16 + Prisma 7 |
| Auth | Better Auth, email + password |
| Validation | Zod 4 |
| Testing | Vitest (unit + integration), Playwright (end-to-end) |

Why these were chosen: [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md).

## Getting started

Requirements: Node.js 22+, npm, and Docker (for the local database). You can use any PostgreSQL 16 instead of Docker.

```bash
git clone https://github.com/Eyerusalemgedion/coursepilot.git
cd coursepilot
cp .env.example .env          # then set BETTER_AUTH_SECRET (see below)
docker compose up -d          # starts Postgres with `coursepilot` and `coursepilot_test` databases
npm install                   # also generates the Prisma client
npm run db:migrate            # creates the tables
npm run db:seed               # loads the institution directory (safe to run again)
npm run dev
```

Open http://localhost:3000 and create an account.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | yes | At least 32 random characters, used to sign sessions. Generate with `openssl rand -base64 32`. |
| `BETTER_AUTH_URL` | yes | The app's public URL, e.g. `http://localhost:3000` |
| `TEST_DATABASE_URL` | no | Overrides the test database (default `.../coursepilot_test`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | no (all or none) | Telegram forwarding for the Inbox. See `docs/TELEGRAM_SETUP.md`; `npm run telegram:poll` for local development, `npm run telegram:webhook` after deploying. |
| `INTEGRATIONS_ENCRYPTION_KEY` | no | Key for encrypting saved calendar links (`openssl rand -base64 32`). Without it a key is derived from `BETTER_AUTH_SECRET`. Changing it means students must add their links again. |
| `INTEGRATIONS_ALLOW_PRIVATE_URLS` | no | `true` only for development and tests: lets calendar links point at localhost. Never on a public server. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no (both or neither) | Google Classroom (read-only) for the Inbox. See `docs/GOOGLE_CLASSROOM_SETUP.md`. |
| `GOOGLE_API_BASE_FOR_TESTS` | no | Tests only: sends Google requests to the fake server in `e2e/fake-google.mjs`. |

`.env` is git-ignored. Never commit real secrets.

## Development commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types and run the TypeScript compiler |
| `npm test` | Unit and integration tests (Vitest, uses the test database) |
| `npm run test:e2e` | Browser tests (Playwright); builds and starts the app on port 3100 |
| `npm run db:migrate` | Create/apply migrations in development |
| `npm run db:deploy` | Apply migrations in production/CI |
| `npm run db:seed` | Load or update the institution directory from `prisma/data/institutions.ts` (run after migrations; safe to repeat) |
| `npm run db:studio` | Browse the database in Prisma Studio |

## Testing

```bash
npm test                       # unit + integration (needs Postgres running)
npx playwright install chromium   # once
npm run test:e2e               # end-to-end
```

GitHub Actions runs lint, type check, unit/integration and end-to-end tests on every pull request. Details: [`docs/TESTING_STRATEGY.md`](docs/TESTING_STRATEGY.md).

## Documentation

| Document | Contents |
|---|---|
| [Product requirements](docs/PRODUCT_REQUIREMENTS.md) | Vision, users, requirements, MVP scope |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Layers, data flow, AI design |
| [Database design](docs/DATABASE_DESIGN.md) | Entities, relationships, ownership rules |
| [User flows](docs/USER_FLOWS.md) | Step-by-step user journeys |
| [Feature specifications](docs/FEATURE_SPECIFICATIONS.md) | Inputs, validation, errors, acceptance criteria |
| [API documentation](docs/API_DOCUMENTATION.md) | Server actions and endpoints |
| [Testing strategy](docs/TESTING_STRATEGY.md) | Test levels and rules |
| [Development roadmap](docs/DEVELOPMENT_ROADMAP.md) | Phases, backlog, risks, status |
| [Architecture decisions](docs/ARCHITECTURE_DECISIONS.md) | Why each technical choice was made |
| [Repository audit](docs/REPOSITORY_AUDIT.md) | Starting state of the repo |

## Contributing workflow

Work on `develop` or a feature branch, open a pull request to `main`. See [`CLAUDE.md`](CLAUDE.md) for project conventions.
