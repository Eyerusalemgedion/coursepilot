# Testing Strategy — CoursePilot

We follow a **V-Model** discipline inside Agile increments: every requirement level has a matching test level, and each increment ships with its tests.

```mermaid
flowchart LR
  R[Requirements<br/>PRODUCT_REQUIREMENTS] -.verified by.-> UAT[Acceptance / E2E tests]
  A[Architecture<br/>SYSTEM_ARCHITECTURE] -.verified by.-> IT[Integration tests]
  D[Module design<br/>FEATURE_SPECIFICATIONS] -.verified by.-> UT[Unit tests]
```

## Tools

| Level | Tool | What it covers | Status |
|---|---|---|---|
| Static | TypeScript (`npm run typecheck`), ESLint (`npm run lint`) | Types, common bugs | Set up |
| Unit | Vitest | Zod schemas, pure helpers, React components (with Testing Library) | Planned for Phase 1 |
| Integration | Vitest + real Postgres test database | Services + Prisma, **ownership/authorization boundaries** | Planned for Phase 1 |
| End-to-end | Playwright | Sign-up → dashboard, core flows in a real browser, responsive viewports | Planned for Phase 1 |
| Accessibility | `@axe-core/playwright` in E2E | Contrast, labels, landmarks | Planned Phase 1–6 |

## What every increment must include
1. Unit tests for new validation schemas and helpers.
2. Integration tests for every new service function, including **at least one cross-user test** (user B cannot read/update/delete user A's record).
3. An E2E test for any new user-facing flow's happy path.
4. `npm run lint`, `npm run typecheck`, `npm test` all pass before commit.

## Integration test database
- A separate database (e.g. `coursepilot_test`) set via `DATABASE_URL` in `.env.test`.
- Migrations applied before the run; tables truncated between tests.
- Never run tests against a production database.

## Security tests (grow every phase, consolidated in Phase 6)
- Unauthenticated access to every protected page/action → redirected/rejected.
- IDOR: every service with an `id` input tested with another user's ID.
- Input validation: oversize strings, wrong types, script tags rendered as text.
- Secrets: CI check that no `.env` file is committed; server-only modules import `server-only`.
- Uploads (Phase 3): MIME/size limits, no path traversal in storage keys.
- AI (Phase 5): proposals cannot execute without approval; AI cannot create assessment results; prompt-injection text in resources cannot trigger actions.

## Acceptance criteria
Each feature in `FEATURE_SPECIFICATIONS.md` lists Given/When/Then style criteria; E2E tests are named after them so a failing test maps to a requirement.

## Manual checks per release
Responsive (360/768/1280 px), keyboard-only navigation, dark mode, slow network, error states.
