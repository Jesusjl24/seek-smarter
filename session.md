# Seek Smarter — project session notes

Seek Smarter is a self-hosted job-search workspace. The React/Vite frontend talks to a Hono Node API backed by SQLite and owner-scoped local uploads.

## Runtime

- `npm run dev` starts Vite and the API watcher.
- `npm run build` builds the frontend and type-checks the server.
- `npm start` serves the production build and API on port 3100 by default.
- Migrations in `server/migrations/` run automatically.
- Runtime state belongs under `data/` and must not be committed.

Configuration is documented in `.env.example`. Process environment values win over `.env`. OpenAI-compatible and Gemini providers are supported; Firecrawl is optional. `PIPELINE_CRON=off` disables scheduling.

## Safety and ownership

Every browser API query must be scoped to the authenticated `user_id`. Generated application documents remain pending until explicit user approval, and the pipeline never applies to jobs. The machine matches endpoint uses a static bearer token bound to one user; configure `AGENT_USER_ID` when an installation has multiple accounts.

Do not edit or delete the production SQLite database or generated token/secret files while developing. Add schema changes as new numbered SQLite migrations and cover ownership-sensitive routes with tests.

## V2 build log

One entry per V2 phase (also logged in `docs/AGENT_LOG.md`). Plan: `docs/proposals/2026-11-29-v2-career-partner.md`. Work is on branch `ccr-12a9546a-jhy1y6`, not `main`.

### Phase 1: themes, density, tone (2026-11-29 22:51 AEDT), done
- Done: 5 themes as full CSS-variable sets (`src/theme/themes.ts`), applied before first paint (`src/theme/settingsStore.ts`); Airy/Compact density; Warm/Direct tone; per-user storage (`server/migrations/0007_user_settings.sql`, `server/src/lib/userSettings.ts`, `/api/user-settings`); Personalization Studio in Career Profile; tone line in the briefing prompt.
- Checks: npm test 159 passed; npm run build OK; eslint on touched files 0 errors.
- Next: Phase 2, Home check-in view and live Radar (G20).

### Phase 2: Home and Radar (2026-11-29 22:59 AEDT), done
- Done: Home page (`src/pages/Home.tsx`, `src/components/home/*`), `GET /api/home` (`server/src/lib/home.ts`), check-in tracking (migration 0008), Radar logic (`src/lib/radar.ts`) re-ranking from stored criteria; briefing moved to `/briefing`; sidebar gains Home.
- Fixed: positional `INSERT INTO users VALUES(...)` in signup and tests, which broke once `users` gained columns.
- Note: SEEK's relative dates ("3d ago") are parsed for the Radar's freshness filter. Grok's Job Library crash fix is still unpushed and was not redone.
- Checks: npm test 177 passed; npm run build OK; eslint on touched files 0 errors.
- Next: Phase 3, Sources adapter layer (G21).

### Phase 3: Sources (2026-11-29 23:03 AEDT), done
- Done: `server/src/lib/sources/` (types, registry, SEEK adapter, not-active stub, store), migration 0009 (`sources`, `jobs.source`), `/api/sources`, Sources panel in Career Profile; pipeline, scheduler, and Home follow each user's source settings. How to add a site: `docs/job-agent.md`.
- Not done by design: scraping new sites. Saved sites stay "not active".
- Checks: npm test 186 passed; npm run build OK; eslint on touched files 0 errors.
- Next: Phase 4, Insights (G22).

### Phase 4: Insights (2026-11-29 23:08 AEDT), done
- Done: `server/src/lib/market.ts`, `server/src/lib/insightsAgent.ts`, migration 0010 (bookmarks), `/api/insights*`, `src/pages/Insights.tsx`, `src/components/home/InsightsStrip.tsx`, `src/lib/agentBus.ts` (handoff to the chat).
- Honesty rules: every figure shows its sample size; under 3 samples says "not enough data"; AI only rephrases computed aggregates.
- Checks: npm test 199 passed; npm run build OK; eslint on touched files 0 errors.
- Next: Phase 5, agent chat and BYO Agent hub (G23).

### Phase 5: agent chat and BYO Agent hub (2026-11-29 23:15 AEDT), done
- Done: `server/src/lib/agentActions.ts` (whitelist, parser, apply), `server/src/lib/agentChat.ts`, `/api/agent-chat`, `/api/agent-chat/apply`, `/api/agent-hub`; `src/components/agent/AgentChat.tsx` (mounted in `MainLayout`), `src/components/me/AgentHub.tsx`, `src/lib/agents.ts` (connector interface).
- Safety: the agent proposes, the user applies; actions are validated server-side; nothing applies to jobs.
- Checks: npm test 214 passed; npm run build OK; eslint on touched files 0 errors.

### V2 status
All five phases are built and pushed to branch `ccr-12a9546a-jhy1y6`. Not merged to `main` and not deployed. Still open: Grok's Job Library crash fix (unpushed), user actions G1 (resume) and G2 (resume schedule), and the four-area navigation consolidation from the proposal (old pages are still reachable alongside the new ones).

### Follow-up: call bugs (2026-11-29 23:46 AEDT), done
- G24: scraper company and salary parsing (`server/src/lib/seekEnrich.ts`), honest empty-picks text (`src/lib/briefing.ts`), hidden empty section, sentence-joined reasons (`asSentences` in `server/src/lib/pipeline.ts`).
- Checks: npm test 221 passed; npm run build OK; eslint on touched files 0 errors.

### Follow-up: resume upload (2026-11-29 23:51 AEDT), done
- G25: `server/src/lib/resumeText.ts` (PDF, DOCX, TXT), `server/src/lib/resumeProfile.ts` (optional AI structure), `/api/resume/parse` takes `file_path`; `ResumeUpload.tsx` no longer sends base64. Build now type-checks the frontend.
- Why it matters: G1 (no resume) was partly a code bug. Upload failed whenever the server had no AI key.
- Checks: npm test 227 passed; npm run build OK.
- Open: G26 dependency advisories (pre-existing).
