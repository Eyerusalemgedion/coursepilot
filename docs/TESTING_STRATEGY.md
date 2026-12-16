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
| Unit | Vitest (`npm test`) | Zod schemas, env parsing, pure helpers | Set up |
| Integration | Vitest + real Postgres test database | Services + Prisma, Better Auth, **ownership boundaries** | Set up |
| End-to-end | Playwright (`npm run test:e2e`), desktop + mobile viewports | Sign up/in/out, dashboard, profile, 404, skip link | Set up |
| Accessibility | `@axe-core/playwright` in E2E (`e2e/accessibility.spec.ts`), WCAG 2.0–2.2 A/AA rules, light + dark | Contrast, labels, ARIA, landmarks on every page | Set up; manual checklist in `ACCESSIBILITY.md` |

## What every increment must include
1. Unit tests for new validation schemas and helpers.
2. Integration tests for every new service function, including **at least one cross-user test** (user B cannot read/update/delete user A's record).
3. An E2E test for any new user-facing flow's happy path, and any new page added to `e2e/accessibility.spec.ts`.
4. `npm run lint`, `npm run typecheck`, `npm test` all pass before commit.

## Integration test database
- A separate database, `coursepilot_test` (override with `TEST_DATABASE_URL`). `vitest.config.ts` points `DATABASE_URL` at it, so tests never touch the dev database.
- `tests/global-setup.ts` runs `prisma migrate deploy` before the run; `resetDatabase()` clears rows between tests.
- E2E tests run against the database in `.env` with unique throwaway emails.
- Never run tests against a production database.

## Security tests (grow every phase, consolidated in Phase 6)
- Unauthenticated access to every protected page/action → redirected/rejected.
- IDOR: every service with an `id` input tested with another user's ID.
- Input validation: oversize strings, wrong types, script tags rendered as text.
- Secrets: CI check that no `.env` file is committed; server-only modules import `server-only`.
- Uploads (Phase 3): MIME/size limits, no path traversal in storage keys.
- AI (Phase 5): no test calls a real provider: unit and integration tests use the scripted adapter (`src/server/ai/scripted.ts`), the Anthropic adapter is tested with a fake `fetch`, and E2E runs with `AI_PROVIDER=scripted`. A1 tests: nothing is sent while AI is off or unconfigured, the daily limit and monthly budget hold (also under parallel requests), usage logs never contain content, one student never sees or uses up another's usage. A3 tests (`src/modules/suggestions/service.test.ts`): nothing runs before approval under *Suggest only* and *Ask each time*; under *Auto for low-risk* only link additions run, and not while AI is off; unknown kinds (delete, results, course changes, exams from AI) are dropped and nothing academic changes; the database refuses `LOW` risk or `autoRun` on other kinds; text in a Library item that asks for changes creates and runs nothing; Undo removes only the suggestion's own link; another student can't propose with, accept, dismiss, undo or see someone's suggestions. `e2e/suggestions.spec.ts` seeds AI suggestions straight into the database (no feature makes them until A4) and drives the rest through the page. A4 tests (`src/modules/topic-suggestions/*.test.ts`, `e2e/ai-topic-suggestions.spec.ts`): only suggestions whose quote is in the named material survive; existing and repeated topics are never proposed; nothing is sent without readable text or candidate topics or while AI is off; unusable replies suggest nothing; tags in the student's text, titles and topic names are defused; the model sees topic keys, never IDs; an accepted topic is `origin = AI` until renamed; links auto-run only with Auto for low-risk; another student's space, course, entry or topics can't be used. A5 tests (`src/modules/assistant/*.test.ts`, `e2e/assistant.spec.ts`): only citations to records the tools returned in this answer survive, otherwise "I couldn't find this in your records"; tools never return another student's records (by search or a guessed ID) and conversations can't be read, continued or deleted by another student; tags in records can't break out of `<record>`; an Amharic question finds Amharic entries; every round counts toward the daily limit and a stopped question saves nothing; a proposal from the chat waits for the student and survives deleting the conversation; the database refuses an answer without a status. Gemini (ADR-048): `src/server/ai/gemini.test.ts` drives the real SDK with a fake `fetch` (request shape, key in a header and never in the URL, JSON schema, thinking level, tool round trip with thought signatures, usage, finish reasons, every HTTP error code, Google's 400 for a bad key, timeout, network failure, retry after 429, key never logged); `src/server/env.test.ts` covers the Gemini settings and which providers a server offers; `src/modules/ai/service.test.ts` covers provider choice (switching turns AI off, nothing reaches a provider the student hasn't accepted, an unoffered provider is refused, one student's choice doesn't touch another's). The **live** check `npm run ai:smoke` (`scripts/ai-smoke/`) is run by hand with a real key and made-up content only; it is never part of `npm test` or CI. A6 tests (`src/lib/next-steps.test.ts`, `src/modules/next-steps/service.test.ts`, `e2e/next-steps.spec.ts`): the fixed order and one-per-kind limit, overdue before upcoming, deadlines outside the window ignored, days counted in the student's time zone, an exam soon puts its course's topic first; steps come only from the student's own records (cross-user), submitted work, dropped courses and resolved questions are left out; the dashboard card with axe.

## Acceptance criteria
Each feature in `FEATURE_SPECIFICATIONS.md` lists Given/When/Then style criteria; E2E tests are named after them so a failing test maps to a requirement.

## Manual checks per release
Responsive (360/768/1280 px), keyboard-only navigation, dark mode, slow network, error states, and the manual items in `ACCESSIBILITY.md`.
