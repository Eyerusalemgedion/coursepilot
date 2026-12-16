# Testing and Release (Phase 6) — Audit and Plan

> **Status: Proposed 2026-12-16, waiting for the owner's decisions (§6).** Nothing is built until this plan is merged. Increments ship one small PR at a time, each reviewed and merged by the owner before the next starts. `DEVELOPMENT_ROADMAP.md` (section "Phase 6") stays the status list.
>
> _Audited against `main` @ `d43ed49` (after PR #51, Phase 5 complete); ADR numbers updated after PR #53 (Gemini provider, ADR-048)._

## 1. What Phase 6 adds, in one paragraph

Phases 1–5 built the product: Academic Hub, Inbox, Fees, Learning Hub, Journal and AI. Phase 6 turns it into something **other students can safely use on the internet**. It adds no new study features. Instead it checks that nobody can see anyone else's data, lets a student take their data with them and delete their account, makes errors visible to us without leaking secrets, checks the app with a keyboard, a screen reader and a slow phone, puts it on real hosting with HTTPS and backups, and ends with a few real students using it and telling us what breaks. The release at the end is **v1.0**.

## 2. Audit: what already exists

| Need | Exists today | Gap |
|---|---|---|
| Automated tests | about **580** Vitest unit/integration tests (real Postgres), **23** Playwright spec files, axe on every page in light and dark; CI runs lint, typecheck, tests, migrations, seed and E2E on every PR and on `main` (last five runs green). | A test that sweeps **every route** with another user's IDs, not only every service. Roadmap still says CI "first run pending" (fixed in this PR). |
| Ownership checks | `where: { id, userId }` everywhere, a cross-user test per service (CLAUDE.md rule), files served only by `/api/files/[fileId]` after an owner check. | A written review of the few places that are not plain services: the 5 API routes, the Telegram webhook, the Google OAuth callback, `after()` background work, AI tools. |
| Security headers | Only on served files (sandboxing CSP). | No CSP, HSTS, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy` on pages. |
| Rate limiting | Better Auth's built-in limiter, **production only**. AI has a daily limit and a monthly budget. | Nothing on uploads, Inbox paste, Moodle/Classroom "Check now". |
| Data export / account deletion | Settings says "planned for Phase 6". Every private table cascades from `User` (87 cascades). | Export, deletion, and removal of **stored files** and **third-party links** (Google token, Telegram link) on deletion; files are not removed by a database cascade. |
| Logging / monitoring | 59 `console.*` calls; `error.tsx` and `not-found.tsx` at the root. | No shared logger, no redaction rule, no health check, nothing tells us when production fails. |
| Accessibility | axe in E2E, `ACCESSIBILITY.md` checklist, skip link, focus styles. | The manual part (keyboard-only walk, screen reader, 320 px, 200 % zoom) has never been done end to end. |
| Privacy / terms | Plain-language `/privacy` (hosting section empty), AI disclosure. | Terms page; hosting, processors and retention in `/privacy`. |
| Hosting | None. Files on a local folder (`.data/files`); `after()` for background work; job runner deferred (ADR-021). | Host, managed Postgres, S3-compatible file storage driver, HTTPS domain, secrets, backups, migrations on deploy, Telegram webhook and Google redirect URL for the real domain. |
| Email | None. | Password reset and email verification need an email provider (1.12, deferred since Phase 1). |
| Live AI | Built and tested with the scripted adapter only. | A live check script (`npm run ai:smoke`, PR #53, Anthropic or Gemini); a run against production comes in R8. |

## 3. Scope and order (proposed)

| # | Item | Roadmap | Depends on | Size |
|---|---|---|---|---|
| R1 | **Security pass.** A written review (`docs/SECURITY_REVIEW.md`) of every API route, server action, `after()` task, webhook, OAuth callback and AI tool, with each finding fixed in the same PR or listed as an issue. New tests: a **route sweep** (user B opens every page and calls every action with user A's IDs and gets 404 or "not found", never data); upload abuse (wrong type with a fake extension, oversized, zip bomb Word file, huge image); prompt-injection text in a note cannot create or run anything. Security headers for every page (CSP with nonces, HSTS, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`). Rate limits on uploads, paste and "Check now". `npm audit` and a secret scan (gitleaks) added to CI. | 6.1 | — | M |
| R2 | **Your data: export and delete account.** Settings → "Download your data": one ZIP with a JSON file per section (studies, courses, tasks, fees, Library, Journal, AI conversations, suggestions) plus your uploaded files, made on request and only for you. Settings → "Delete account": asks for your password and for you to type `delete my account`, then removes every row (cascade), every stored file, revokes the Google token, unlinks Telegram, and signs you out. Tests: after deletion **nothing with that user's ID is left** in any table or in file storage; user B can never download user A's export. `/privacy` updated with what is deleted and when. | 6.2 | R1 | M |
| R3 | **Errors you can see, secrets you can't.** One server logger (`src/server/log.ts`) with levels, a request ID, and **redaction** of keys, tokens, passwords, cookies and message content (tested). All `console.*` calls replaced. `error.tsx` per app section so one broken card doesn't blank the app, with a "Try again" and the request ID to quote. `/api/health` (database reachable, storage writable, nothing secret in the reply). Monitoring choice: see Q3. | 6.4 | — | S |
| R4 | **Accessibility and phone audit.** The manual checklist in `ACCESSIBILITY.md` done on every page: keyboard only, NVDA or VoiceOver, 320 px width, 200 % zoom, reduced motion, light and dark. Findings fixed; the results table committed to the doc. | 6.3 | — | M |
| R5 | **Speed.** Lighthouse on the landing page, dashboard, Journal, Library and Inbox (phone profile, slow network); `EXPLAIN` on the heaviest queries (dashboard, timeline, search) with indexes where they help; image sizes and fonts checked; print stylesheet for notes and journal entries. Before/after numbers in the PR. | 6.6 | — | S |
| R6 | **Hosting and deployment.** Host and database per Q1; **S3-compatible storage driver** next to the local one (ADR-033 planned it); `prisma migrate deploy` on each release; secrets only in the host's settings; HTTPS domain; Telegram webhook and Google OAuth redirect switched to the real URL; daily database backups with **one restore actually tried**; a staging copy for UAT. `/privacy` hosting section filled. `docs/DEPLOYMENT.md` with every step so you can redo it alone. | 6.7 | R1, R3 | L |
| R7 | **Email: password reset and verify email.** Better Auth's reset and verification flows through the provider in Q2, with rate limits and tests using a fake mail sender. Closes 1.12. | 1.12 | R6 | S |
| R8 | **Release candidate and user testing.** Terms page and final `/privacy` (6.5); social preview image; a short Help/FAQ page with a contact address; live AI check on production with a small budget (`npm run ai:smoke`; a free-tier Gemini key is for made-up data only, so real students' notes need a paid key, ADR-048); UAT with a few students (Q6) using a written script and a feedback form; bugs fixed; `CHANGELOG.md`; tag **v1.0** after your approval. | 6.5, 6.8 | R2–R7 | M |

Each increment: tests first where they find bugs, Zod-validated actions returning `{ ok, data | error, fieldErrors }`, axe on any new page, docs updated, its own branch → PR into `main`, explained (architecture, key decisions, how to test by hand) before the next starts.

**Why this order:** R1 first because security fixes can change code that later increments touch, and nothing should go online before it. R2 next because a public app must let people leave with their data before anyone signs up. R3–R5 are independent and small. R6 needs the earlier fixes in place, and R7 needs a real domain to send email from. R8 is last because students should test the real, deployed thing.

**Deliberately not in Phase 6 (feature freeze until v1.0):** Inbox AI extraction (I5), reading photos and scans, AI-assisted setup (O10), projects and skills (H7/4.8), institution logos (O9), fee suggestions from the Inbox (O11), Telegram auto-collection (I7), Gmail/Outlook (I8), Moodle web services, email forwarding (I6 rest), a job runner (ADR-021, unless R6's host needs one). They go into a **post-release backlog** that you order after UAT, using what students actually asked for. Analytics and a cookie banner only if you say yes in Q7.

## 4. How it fits together (first cut; details in each PR)

- **Hosting shape (Q1).** CoursePilot is one Next.js app plus Postgres plus private files. Background work runs with `after()` inside the request, so it needs no separate worker today. The only piece that can't move as-is is file storage: a serverless host has no disk that survives, so files go to an S3-compatible bucket (private, no public URLs; still served only through `/api/files/[fileId]`).
- **Export is a snapshot, not a feed.** It is built on request from the same services the pages use (so ownership rules apply automatically), streamed as a ZIP, and not stored.
- **Deletion order matters.** Files are removed from storage and Google access is revoked *before* the user row is deleted, because once the row is gone we no longer know which files were theirs. If file removal fails, the account is not deleted and the student sees an error, so nothing is left orphaned silently.
- **Logs never hold content.** Same rule as the AI usage log: what happened, to which record ID, how long it took and whether it failed; never note text, messages, file contents, tokens or keys.

## 5. Decisions to make (ADRs written when answered)

- **ADR-049 Security headers and rate limits** (R1).
- **ADR-050 Data export and account deletion** (R2): ZIP format, order of deletion, third-party revocation.
- **ADR-051 Logging, redaction and monitoring** (R3).
- **ADR-052 Hosting, database, file storage and backups** (R6).
- **ADR-053 Email provider** (R7).

## 6. Questions for the owner

1. **Order.** R1 → R8 as above, one PR each, waiting for your merge before the next? Recommended: **yes**. R3, R4 and R5 can swap if you'd rather see something visible sooner.

2. **Hosting (Q1).** Options, all with HTTPS and a managed Postgres; prices and free-tier limits are checked again at R6 because they change often:
   - **a. Vercel (app) + a managed Postgres (Neon or Supabase) + an S3-compatible bucket (Cloudflare R2 or Supabase Storage).** Made by the Next.js team, so Next 16 features work first; free tiers fit a small test group. Needs the S3 driver.
   - **b. One container host (Render, Railway or Fly.io) with a persistent disk.** Keeps the local file driver and allows a worker later, but disks and always-on servers usually cost money.
   - **c. A university or own server.** Most control, most work (updates, backups, HTTPS are yours).
   Recommended: **a**. Do you already have accounts with any of these, or a domain name?

3. **Email provider (Q2) for password reset.** Recommended: **a transactional email service with a free tier (for example Resend or Brevo), set up in R7**. Without it, a student who forgets their password is locked out, which is not acceptable for real users. Alternative: release without reset and fix accounts by hand.

4. **Error monitoring (Q3).** Recommended: **the host's own logs plus `/api/health`, no third-party error service for v1**, so there is one less company receiving data and `/privacy` stays short. Alternative: Sentry's free tier (better alerts, but error reports leave our servers and must be listed in `/privacy`).

5. **Export format.** Recommended: **ZIP with JSON per section plus your original files**. Alternative: JSON only (smaller, but files would have to be downloaded one by one).

6. **User testing (Q6).** Recommended: **3–5 classmates for one or two weeks on the staging copy**, AI off by default (they can turn it on; the daily limit and monthly budget apply; only with a paid provider key, because free-tier Gemini is for made-up data only), with a short task script and a feedback form. Who would you ask, and is their data allowed to move to the real site afterwards or should staging be wiped?

7. **Analytics (Q7).** Recommended: **none for v1**, so no cookie banner is needed (sign-in cookies are essential and need no banner). Alternative: privacy-friendly analytics, opt-in, with a banner.

8. **Feature freeze.** Everything in "Deliberately not in Phase 6" waits until after v1.0 and is ordered from UAT feedback. Recommended: **yes**. Is anything there a must-have for your first users?

9. **Account deletion timing.** Recommended: **immediate** after the password + typed confirmation. Alternative: a 7-day grace period where you can sign in to cancel (kinder to mistakes, but more code and data kept longer).
