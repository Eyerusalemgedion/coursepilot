# CLAUDE.md — CoursePilot

CoursePilot is a Personal Learning Management System (Next.js 16 App Router, TypeScript, Tailwind 4, PostgreSQL, Prisma, Better Auth). Read `docs/` before large changes; `docs/DEVELOPMENT_ROADMAP.md` says what is actually built.

@AGENTS.md

## Commands
- `npm run dev` — dev server on http://localhost:3000
- `npm run lint` — ESLint
- `npm run typecheck` — generates Next route types, then `tsc --noEmit`
- `npm run build` — production build

(Test, database and other commands are added to this list in the increment that introduces them.)

## Next.js 16 gotchas
- Check `node_modules/next/dist/docs/` before using an API from memory.
- `proxy.ts` replaces `middleware.ts`, and it is not a security boundary.
- `params` / `searchParams` are Promises; `PageProps<'/route'>` and `LayoutProps<'/route'>` are generated global types.

## Architecture rules
- Modular monolith. Routes in `src/app` stay thin; logic lives in `src/modules/<module>/{schema,service,actions}.ts`; infrastructure in `src/server/`.
- Only services touch Prisma. Server-only files `import "server-only"`.
- Every private table has `userId`; every query on private data filters by the session user's ID (`where: { id, userId }`). Never trust IDs or user IDs from the client.
- Validate every action input with Zod on the server. Return `{ ok, data | error, fieldErrors }`, never fake success.
- AI-created content carries `origin = AI`; AI changes go through `AIAction` proposals and user approval.
- No hardcoded mock data standing in for real features; use honest empty states or "Coming soon" pages.

## Development rules
- Small increments: plan → implement → tests → `lint` + `typecheck` + tests pass → update docs → commit.
- Work on `develop` or feature branches; open PRs to `main`. Never push to `main`, force-push, or rewrite shared history without explicit approval.
- Never commit `.env*` files or secrets (`.env.example` is the exception).
- Every new service needs a cross-user authorization test.
- Keep docs truthful: mark features Planned / In progress / Done in `docs/DEVELOPMENT_ROADMAP.md`; record significant choices in `docs/ARCHITECTURE_DECISIONS.md`.
- The owner is a CS student: explain non-obvious decisions in PR descriptions and comments.
