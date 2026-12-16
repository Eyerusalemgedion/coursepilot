# CLAUDE.md — CoursePilot

CoursePilot is a Personal Learning Management System (Next.js 16 App Router, TypeScript, Tailwind 4, PostgreSQL, Prisma, Better Auth). Read `docs/` before large changes; `docs/DEVELOPMENT_ROADMAP.md` says what is actually built.

@AGENTS.md

## Commands
- `npm run dev` — dev server on http://localhost:3000
- `npm run lint` — ESLint
- `npm run typecheck` — generates Next route types, then `tsc --noEmit`
- `npm run build` — production build
- `npm test` — Vitest unit + integration tests (test DB `coursepilot_test`, see `vitest.config.ts`)
- `npm run test:e2e` — Playwright (set `PW_CHROME_CHANNEL=chrome` to use system Chrome)
- `npm run ai:smoke` — LIVE AI check with made-up data (`AI_SMOKE_PROVIDER=gemini|anthropic` + key in `.env`); run by hand, never in CI (ADR-048)
- `npm run db:migrate` — new/apply migration (dev); `npx prisma generate` after schema edits
- `npm run db:seed` — upsert the institution directory from `prisma/data/institutions.ts` (plain Node, by slug)
- `docker compose up -d` — local Postgres

## Key files
- `prisma/schema.prisma` — data model (Prisma 7; client generated to `src/generated/prisma`, import from `@/generated/prisma/client`)
- `src/server/{env,db,auth,session}.ts` — validated env, Prisma client, Better Auth, `requireUser()`
- `src/server/storage` + `src/modules/files` — private file storage (ADR-033); files are served only by `/api/files/[fileId]`
- `src/lib/navigation.ts` — app sections and whether each is available or planned
- `src/app/(app)` signed-in pages, `(auth)` sign-in/up, `(marketing)` landing
- `docs/DESIGN.md` — design system: palette, theme switching, type, imagery rules
- `src/app/globals.css` — design tokens (shadcn names: `primary`, `muted-foreground`, `accent`, `card`, ...); never use raw colours in components

## UI toolkit
- Components: shadcn/ui (`components.json`, style `base-nova`). Add with `npx shadcn add <name>`; files land in `src/components/ui/`. Merge classes with `cn()` from `@/lib/utils`.
- Icons: `lucide-react`. Icons are `aria-hidden` by default; icon-only buttons need an `aria-label`.
- Accessibility: target WCAG 2.2 AA. Follow `docs/ACCESSIBILITY.md`; add every new page to `e2e/accessibility.spec.ts` (axe).
- Design skills in `.claude/skills/` (installed with `npx skills add`, pinned in `skills-lock.json`): `frontend-design`, `wensity-layout`, `wensity-typography`, `wensity-ui-copy`.

## Next.js 16 gotchas
- Check `node_modules/next/dist/docs/` before using an API from memory.
- `proxy.ts` replaces `middleware.ts`, and it is not a security boundary.
- `params` / `searchParams` are Promises; `PageProps<'/route'>` and `LayoutProps<'/route'>` are generated global types.
- `error.tsx` receives `retry` (not `reset`).
- React resets forms after a server action; echo back typed values (not passwords) in the action result.

## Architecture rules
- Modular monolith. Routes in `src/app` stay thin; logic lives in `src/modules/<module>/{schema,service,actions}.ts`; infrastructure in `src/server/`.
- Only services touch Prisma. Server-only files `import "server-only"`.
- Every private table has `userId`; every query on private data filters by the session user's ID (`where: { id, userId }`). Never trust IDs or user IDs from the client.
- Validate every action input with Zod on the server. Return `{ ok, data | error, fieldErrors }`, never fake success.
- AI-created content carries `origin = AI`; AI changes go through `SuggestedAction` proposals (`src/modules/suggestions`, ADR-044) and user approval; only link additions may auto-run, with Undo.
- No hardcoded mock data standing in for real features; use honest empty states or "Coming soon" pages.

## Development rules
- Small increments: plan → implement → tests → `lint` + `typecheck` + tests pass → update docs → commit.
- Work on `develop` or feature branches; open PRs to `main`. Never push to `main`, force-push, or rewrite shared history without explicit approval.
- Never commit `.env*` files or secrets (`.env.example` is the exception).
- Every new service needs a cross-user authorization test.
- Keep docs truthful: mark features Planned / In progress / Done in `docs/DEVELOPMENT_ROADMAP.md`; record significant choices in `docs/ARCHITECTURE_DECISIONS.md`.
- The owner is a CS student: explain non-obvious decisions in PR descriptions and comments.
