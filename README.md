# CoursePilot

**Your learning, organized. Your progress, remembered.**

CoursePilot is a Personal Learning Management System for students and lifelong learners. It brings together formal education (institutions, courses, deadlines) and independent learning (Learning Spaces, resources, notes) into one persistent, searchable record of what you have learned, with AI assistance that always asks before changing your data.

> **Project status: early development.** The product is being built in phases. See [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md) for what is done and what is planned. The feature list below describes the target product; most of it is **not built yet**.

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
| Database | PostgreSQL + Prisma (planned, Phase 1) |
| Auth | Better Auth, email + password (planned, Phase 1) |
| Validation | Zod (planned, Phase 1) |
| Testing | Vitest, Playwright (planned, Phase 1) |

Why these were chosen: [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md).

## Getting started

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/Eyerusalemgedion/coursepilot.git
cd coursepilot
npm install
npm run dev
```

Open http://localhost:3000.

### Environment variables

None are required yet. They will be listed in `.env.example` when the database and authentication are added.

## Development commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types and run the TypeScript compiler |

## Testing

No automated tests exist yet. The plan is in [`docs/TESTING_STRATEGY.md`](docs/TESTING_STRATEGY.md); test commands will be added here with the first tests.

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
