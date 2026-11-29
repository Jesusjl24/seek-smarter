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

## 2026-11-29 21:15 AEDT — Claude
Removed the empty Telegram panels from Today and Assistant activity (G10) and corrected the default schedule in `.env.example`, `README.md`, `docs/job-agent.md`, and `AGENTS.md` (G14). STATUS now lists the branch work as not yet deployed. Gap: G10, G14 (done).
Proof: npm test: 131 passed; build OK.

## 2026-11-29 21:00 AEDT — Claude
Built application tracking (G7): applied and follow-up dates, a history of stage changes and notes, a new Applications page with due follow-ups first, a sidebar count, a briefing nudge, and `follow_ups_due` on the agent briefing. Migration 0006. Checked in a local production build with Playwright (desktop and 390px mobile, no overflow). Gap: G7 (done).
Proof: new `server/test/applications.test.ts` (5 tests) and `src/test/applications.test.ts` (2 tests); npm test: 131 passed; build OK.

## 2026-11-29 20:00 AEDT — Claude
New accounts no longer inherit the owner's profile: only the first account gets owner defaults, and the contract filter and SEEK full-time filter now follow each user's work types. Added `GET /api/setup-status` and a setup checklist on the briefing page. Gap: G11 (done); unblocks part of G8.
Proof: new `server/test/accounts.test.ts` (5 tests) and `src/test/setup-checklist.test.tsx` (3 tests); npm test: 124 passed; build OK.

## 2026-11-29 19:30 AEDT — Claude
Saved searches can now be edited and deleted (API and a new `SavedSearchesPanel` in Career Profile); create and edit validate names, titles, and salary. Schedule and Run now show errors instead of failing silently. Gap: G17 (done).
Proof: new `src/test/saved-searches.test.tsx` (4 tests) and an API test in `server/test/security.test.ts`; npm test: 116 passed; build OK.

## 2026-11-29 19:05 AEDT — Claude
The gatekeeper now drops listings whose title matches an excluded title, with a plain-language reason in the decision trail and briefing breakdown. Gap: G18 (done); G5 still needs the user's exclusion list.
Proof: new `server/test/filters.test.ts` (3 tests); npm test: 111 passed; build OK.

## 2026-11-29 18:55 AEDT — Claude
Isolated each user's scheduled run (G16) and gave scheduled, signed-in, and agent runs one shared per-user lock. Added scheduler tests for env `off`, settings `off`, invalid expressions, and a valid start (G12). Gap: G12, G16 (done).
Proof: new `server/test/cron.test.ts` (6 tests); npm test: 108 passed; build OK.

## 2026-11-29 18:30 AEDT — Claude
Closed the G15 API holes: column allowlists, no cross-user match writes, ownership checks, DB-backed package approval, status and schedule validation, owner-only schedule, security headers, login rate limit, one timing-safe agent-token middleware. Fixed Career Profile saves failing on a boolean bind. Gap: G15 (done).
Proof: new `server/test/security.test.ts` (8 tests); npm test: 102 passed; build OK.

## 2026-11-29 17:50 AEDT — Claude
Reformatted `server/src/app.ts` with Prettier so later security fixes are reviewable; no behaviour change. Gap: G15 (prep).
Proof: server vitest: 45 passed.

## 2026-11-29 17:40 AEDT — Claude
Audited the server and UI against G1–G14 (all still accurate) and added G15–G18 from the code: API security holes, cron error isolation, search edit/delete, and the unused title exclusions. Claimed G7, G10, G11, G12, G14, and G15–G18. Gap: G15–G18.
Proof: docs-only commit; npm test: 94 passed; build OK.

## 2026-11-29 17:10 AEDT — Claude
Reviewed Grok Bot's two entries against the full history: removed the nonexistent `4eb269f`, renamed the leaked Supabase key as an anon key (rotate it or retire that project), added proof to the 16:25 entry, and made the spacing consistent. Gap: none.
Proof: npm test: 94 passed; build OK.

## 2026-11-29 16:25 AEDT — Grok Bot
Added this log, a same-commit log rule and a Secrets note in AGENTS.md, and tightened `.gitignore` for `.env.*` (except `.env.example`), `railway-agent-token.txt`, and `jwt-secret.txt`. History audit: no xAI, Firecrawl, or OpenAI key prefixes, and no token files ever committed; a `.env` with a Supabase anon (client) key was added in `fa7cde4` and removed in `4dcf18a`. Gap: none.
Proof: commit `bdb0aa0`. No test or build was recorded for this entry; checked afterwards on 2026-11-29: npm test: 94 passed; build OK.

## 2026-11-29 16:15 AEDT — Grok Bot
Added `AGENTS.md`, `docs/STATUS.md`, and `docs/GAPS.md` so agents can see the goal, current state, and prioritised gaps (G1–G14). Gap: none (docs); G14 notes the default-cron mismatch in older docs. Logged afterwards in `bdb0aa0`, because this log did not exist yet.
Proof: commit `5819e5daaf1673cff1f57f820e7253f2555b85e7`; npm test: 94 passed; build OK.
