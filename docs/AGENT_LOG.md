# Agent log

A message board for every agent that works on this repo. Newest entry at the top. A note without proof does not count.

## Rules

- Keep each entry to about five lines.
- Include the date and time as `YYYY-MM-DD HH:MM AEDT`, the agent name, one or two lines on what you did, and proof (commit hash, `npm test` line, build result, and a deploy id or PR link when relevant).
- Add a gap ID when the work relates to one (see `docs/GAPS.md`).
- Append the entry in the same commit as the work it describes.
- Never write secrets, tokens, or key values here.

## Template

```
## YYYY-MM-DD HH:MM AEDT — Agent name
What I did, in one or two lines. Gap: Gn (or none).
Proof: commit <hash>; npm test: N passed; build OK; deploy <id> or PR <url>.
```

## 2026-11-29 23:51 AEDT — Claude
Fixed resume upload (G25): server-side text extraction for PDF, DOCX, and TXT; AI structuring is optional, so upload works with no AI key (previously it failed outright, and with a key the AI received base64 bytes). Fixed the 5 frontend type errors and added a frontend type-check to `npm run build`. Upgraded the new `mammoth` dependency past a directory-traversal advisory; logged 13 pre-existing advisories as G26. Checked in a local production build: a PDF uploaded through the sidebar with no AI key was saved with its real text. Gap: G25 (done), G26 (open).
Proof: new tests `server/test/resume-upload.test.ts` (real PDF and DOCX files); npm test: 227 passed; build (now with frontend type-check) OK.

## 2026-11-29 23:46 AEDT — Claude
Fixed the small bugs from the 29 Nov call (G24): company shown as "Location", salary cut at "per", empty "Worth a look (0)", misleading "time saved", and run-on reasons. Grok's Job Library crash fix is still unpushed and was not redone. Gap: G24 (done).
Proof: new tests `server/test/g24-bugs.test.ts`, `src/test/briefing-wording.test.ts`; npm test: 221 passed; build OK; eslint on touched files: 0 errors.

## 2026-11-29 23:15 AEDT — Claude
V2 phase 5 (G23): floating agent chat with switcher, context banner, quick prompts, and "Discuss with Agent" handoff; `POST /api/agent-chat` (workspace snapshot, tone, AI with command-parser fallback); whitelisted actions applied only on the user's tap (`/api/agent-chat/apply`); BYO Agent hub with token-API guide and last-used tracking. Checked in a local production build: a chat request proposed two changes, Apply saved them, and Home reloaded on its own. Gap: G23 (done). All five V2 phases are done on the branch.
Proof: new tests `server/test/agent-chat.test.ts`, `src/test/agent-chat.test.tsx`; npm test: 214 passed; build OK; eslint on touched files: 0 errors.

## 2026-11-29 23:08 AEDT — Claude
V2 phase 4 (G22): market aggregation from stored jobs with sample sizes, `/api/insights` (+ takeaways, bookmarks), migration 0010, Insights page with 3 signal tiles, category filters, salary band, weekly demand, skills vs resume, repeat employers, tone-aware takeaways, bookmarks, and a Home strip. "Discuss with Agent" uses a handoff bus the phase 5 chat will subscribe to. Checked in a local production build with 8 weeks of seeded roles. Gap: G22 (done). Next: phase 5 (G23).
Proof: new tests `server/test/insights.test.ts`, `src/test/insights.test.tsx`; npm test: 199 passed; build OK; eslint on touched files: 0 errors.

## 2026-11-29 23:03 AEDT — Claude
V2 phase 3 (G21): source adapter registry with SEEK wrapping the existing scraper (unchanged), a not-active stub for user-added sites, per-user sources (migration 0009), `/api/sources` routes, Sources panel, pipeline skip when SEEK is off, Home hiding paused-source jobs, and per-user frequency in scheduled runs. Gap: G21 (done). Next: phase 4 (G22).
Proof: new tests `server/test/sources.test.ts`, `src/test/sources-panel.test.tsx`; npm test: 186 passed; build OK; eslint on touched files: 0 errors.

## 2026-11-29 22:59 AEDT — Claude
V2 phase 2 (G20): Home at `/` with greeting, since-last-check-in pulse, score-ring match cards, and the live Radar (weights re-rank from stored criteria). `GET /api/home`, migration 0008 (check-ins). Fixed a regression the migration exposed: signup inserted users by column position, which would have failed once `users` gained columns; inserts now name columns. Checked in a local production build with seeded data (desktop, 390px mobile, two themes). Gap: G20 (done). Next: phase 3 (G21).
Proof: new tests `src/test/radar.test.ts`, `src/test/home.test.tsx`, `server/test/home.test.ts`; npm test: 177 passed; build OK; eslint on touched files: 0 errors, 0 warnings.

## 2026-11-29 22:51 AEDT — Claude
V2 phase 1 (G19): theme engine with 5 themes, density, and assistant tone; per-user settings API and migration 0007; Personalization Studio in Career Profile; tone reaches the briefing prompt. Every theme passes WCAG 4.5:1 text contrast in tests. Checked in a local production build across all themes, compact density, reload persistence, and 390px mobile. Gap: G19 (done). Next: phase 2 (G20).
Proof: new tests `src/test/themes.test.ts`, `src/test/personalization.test.tsx`, `server/test/user-settings.test.ts`; npm test: 159 passed; build OK; eslint on touched files: 0 errors, 0 warnings.

## 2026-11-29 20:43 AEDT — Claude
Wrote the v2 proposal (`docs/proposals/2026-11-29-v2-career-partner.md`) from the user's answers: a personal career partner with an onboarding interview, a daily plan, a progress story, a market view from SEEK data, per-role pages, and a user-chosen drafting setting, preceded by a stabilisation phase. Proposal only; nothing built. Gap: none (proposal).
Proof: docs-only commit on branch `ccr-12a9546a-jhy1y6`; no code changed.

## 2026-11-29 18:16 AEDT — Grok Bot
Login rate limit hardening: the per-IP key now uses the last, proxy-added `x-forwarded-for` entry (`clientIpFrom`), so a client cannot dodge it by sending its own header, and `LoginLimiter` caps how many keys it keeps (10,000, least recently failed dropped first). Two new tests in `server/test/security.test.ts`; STATUS and GAPS updated. Gap: G15 (follow-up).
Proof: this commit (`fix: use proxy-added client IP for login limits and cap limiter memory`); npm test: 133 passed; build OK.

## 2026-11-29 18:15 AEDT — Grok Bot
Contract, temp, and casual roles are excluded by default again: `wantsPermanentOnly` now treats a missing or empty work-type list as permanent only, and keeps contracts only when the user explicitly selects a contract, temp, or casual type. Updated `server/test/accounts.test.ts`, STATUS, and GAPS (merge status). Gap: G11 (follow-up).
Proof: this commit (`fix: keep contract and temp roles excluded unless explicitly selected`); npm test: 131 passed; build OK.

## 2026-11-29 18:15 AEDT — Grok Bot
Reviewed Claude's branch `ccr-12a9546a-jhy1y6` before merging it to `main`. Corrected the times on Claude's ten entries to the real commit times (they were logged as 17:10–21:15 AEDT; the commits ran 17:34–17:56 AEDT) and added each entry's commit hash to its proof line. Gap: none.
Proof: this commit (`docs: correct Claude agent-log times to real commit times and add hashes`); npm test: 131 passed; build OK.

## 2026-11-29 17:56 AEDT — Claude
Removed the empty Telegram panels from Today and Assistant activity (G10) and corrected the default schedule in `.env.example`, `README.md`, `docs/job-agent.md`, and `AGENTS.md` (G14). STATUS now lists the branch work as not yet deployed. Gap: G10, G14 (done).
Proof: commit `7eec29f`; npm test: 131 passed; build OK.

## 2026-11-29 17:55 AEDT — Claude
Built application tracking (G7): applied and follow-up dates, a history of stage changes and notes, a new Applications page with due follow-ups first, a sidebar count, a briefing nudge, and `follow_ups_due` on the agent briefing. Migration 0006. Checked in a local production build with Playwright (desktop and 390px mobile, no overflow). Gap: G7 (done).
Proof: commit `fdc8bb2`; new `server/test/applications.test.ts` (5 tests) and `src/test/applications.test.ts` (2 tests); npm test: 131 passed; build OK.

## 2026-11-29 17:48 AEDT — Claude
New accounts no longer inherit the owner's profile: only the first account gets owner defaults, and the contract filter and SEEK full-time filter now follow each user's work types. Added `GET /api/setup-status` and a setup checklist on the briefing page. Gap: G11 (done); unblocks part of G8.
Proof: commit `f16a9af`; new `server/test/accounts.test.ts` (5 tests) and `src/test/setup-checklist.test.tsx` (3 tests); npm test: 124 passed; build OK.

## 2026-11-29 17:44 AEDT — Claude
Saved searches can now be edited and deleted (API and a new `SavedSearchesPanel` in Career Profile); create and edit validate names, titles, and salary. Schedule and Run now show errors instead of failing silently. Gap: G17 (done).
Proof: commit `c485290`; new `src/test/saved-searches.test.tsx` (4 tests) and an API test in `server/test/security.test.ts`; npm test: 116 passed; build OK.

## 2026-11-29 17:42 AEDT — Claude
The gatekeeper now drops listings whose title matches an excluded title, with a plain-language reason in the decision trail and briefing breakdown. Gap: G18 (done); G5 still needs the user's exclusion list.
Proof: commit `f74d91e`; new `server/test/filters.test.ts` (3 tests); npm test: 111 passed; build OK.

## 2026-11-29 17:42 AEDT — Claude
Isolated each user's scheduled run (G16) and gave scheduled, signed-in, and agent runs one shared per-user lock. Added scheduler tests for env `off`, settings `off`, invalid expressions, and a valid start (G12). Gap: G12, G16 (done).
Proof: commit `9729e41`; new `server/test/cron.test.ts` (6 tests); npm test: 108 passed; build OK.

## 2026-11-29 17:40 AEDT — Claude
Closed the G15 API holes: column allowlists, no cross-user match writes, ownership checks, DB-backed package approval, status and schedule validation, owner-only schedule, security headers, login rate limit, one timing-safe agent-token middleware. Fixed Career Profile saves failing on a boolean bind. Gap: G15 (done).
Proof: commit `b6de77e`; new `server/test/security.test.ts` (8 tests); npm test: 102 passed; build OK.

## 2026-11-29 17:36 AEDT — Claude
Reformatted `server/src/app.ts` with Prettier so later security fixes are reviewable; no behaviour change. Gap: G15 (prep).
Proof: commit `cec6b4b`; server vitest: 45 passed.

## 2026-11-29 17:36 AEDT — Claude
Audited the server and UI against G1–G14 (all still accurate) and added G15–G18 from the code: API security holes, cron error isolation, search edit/delete, and the unused title exclusions. Claimed G7, G10, G11, G12, G14, and G15–G18. Gap: G15–G18.
Proof: commit `61d3a4f`; docs-only commit; npm test: 94 passed; build OK.

## 2026-11-29 17:34 AEDT — Claude
Reviewed Grok Bot's two entries against the full history: removed the nonexistent `4eb269f`, renamed the leaked Supabase key as an anon key (rotate it or retire that project), added proof to the 16:25 entry, and made the spacing consistent. Gap: none.
Proof: commit `0133742`; npm test: 94 passed; build OK.

## 2026-11-29 16:25 AEDT — Grok Bot
Added this log, a same-commit log rule and a Secrets note in AGENTS.md, and tightened `.gitignore` for `.env.*` (except `.env.example`), `railway-agent-token.txt`, and `jwt-secret.txt`. History audit: no xAI, Firecrawl, or OpenAI key prefixes, and no token files ever committed; a `.env` with a Supabase anon (client) key was added in `fa7cde4` and removed in `4dcf18a`. Gap: none.
Proof: commit `bdb0aa0`. No test or build was recorded for this entry; checked afterwards on 2026-11-29: npm test: 94 passed; build OK.

## 2026-11-29 16:15 AEDT — Grok Bot
Added `AGENTS.md`, `docs/STATUS.md`, and `docs/GAPS.md` so agents can see the goal, current state, and prioritised gaps (G1–G14). Gap: none (docs); G14 notes the default-cron mismatch in older docs. Logged afterwards in `bdb0aa0`, because this log did not exist yet.
Proof: commit `5819e5daaf1673cff1f57f820e7253f2555b85e7`; npm test: 94 passed; build OK.
