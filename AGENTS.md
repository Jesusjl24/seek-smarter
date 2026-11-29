# Seek Smarter — notes for collaborating agents

Seek Smarter is an autonomous job-finding assistant for one user with high cognitive load. It scrapes SEEK on a schedule, grades and filters listings with AI, and produces a daily briefing. Each briefing item has a grade, a why-apply note, and a link to the SEEK listing. A run timeline and a per-job decision trail show how the agents reached each conclusion. Like and dislike feedback feeds back into later grades. Uploads can be deleted.

The pipeline never applies to jobs. Resume and cover-letter drafts stay pending until the user reviews and approves them, and drafting is off by default (`auto_generate_drafts` is 0).

## User targets

These defaults are seeded for the owner (the first account) in `server/src/lib/ownerDefaults.ts`. Later accounts start with an empty profile and no saved searches, and the briefing page shows a setup checklist:

- Roles: senior or lead Digital Transformation Lead, Operations Manager, or CRM Manager.
- Location: Sydney, remote within Australia, or hybrid.
- Salary: $140k base floor; ideal band $150k–$180k (AUD). The default target stored in preferences is $165k.
- Work type: full time only. Contract, temp, and casual roles are filtered out.
- Do not draft a resume or cover letter unless the user turns that setting on, or asks for a draft.

Industry and employer exclusions have not been named yet, so `excluded_industries` is empty.

## Stack

- Frontend: React and Vite (dev server on port 8080; `/api` and `/uploads` proxy to the API).
- API: Node, Hono (`server/src/app.ts`), served by `@hono/node-server`.
- Database: SQLite via `better-sqlite3`. Migrations in `server/migrations/` run on startup.
- Scheduler: `node-cron` in `server/src/cron.ts`.
- AI: default provider is xAI, model `grok-4.3`, used for grading, why-apply text, briefing prose, resume parsing, and optional drafts. OpenAI-compatible and Gemini providers are also supported.
- Scraping: Firecrawl when `FIRECRAWL_API_KEY` is set; otherwise a best-effort direct SEEK request.
- Deployed on Railway at https://seek-smarter-production.up.railway.app, with a `/data` volume for the database and uploads.

## Repo layout

- `server/src/` — API entry (`index.ts`), app and routes (`app.ts`), config, cron, auth, AI client, and `lib/` (pipeline, scoring, traces, learning, SEEK scrape).
- `server/migrations/` — numbered SQLite migrations.
- `server/test/` — API and pipeline Vitest suites.
- `src/` — React UI (`pages/`, `components/`, `lib/`, `hooks/`). Home is the briefing (`/`).
- `src/test/` — frontend Vitest suites.
- `docs/` — `STATUS.md` (current state), `GAPS.md` (prioritised work), and `job-agent.md` (pipeline and agent-poll details).
- `README.md` — self-hosting. `session.md` — local safety notes. `SECURITY_TODO.md` — pre-public hardening.
- `Dockerfile` — production image. Runtime state belongs in `data/` and is gitignored.

Stub files under `server/src/routes/` are comments only; routes are registered in `createApp`.

## Install, run, test, and build

Requires Node.js 22+ and npm. Native build tools are needed if `better-sqlite3` has no prebuilt binary.

```sh
cp .env.example .env
# Set a strong JWT_SECRET and the AI / Firecrawl keys you will use.
npm install
npm run dev
```

Scripts from `package.json`:

- `npm run dev` — Vite and the API with reload (UI `http://localhost:8080`, API `http://localhost:3100`).
- `npm test` — frontend and server Vitest suites.
- `npm run test:watch` — Vitest in watch mode.
- `npm run lint` — ESLint.
- `npm run build` — Vite production build plus server type-check (`tsc -p server/tsconfig.json`).
- `npm run build:dev` — Vite build in development mode.
- `npm run preview` — Vite preview of the frontend build.
- `npm start` — production API; in `NODE_ENV=production` it also serves `dist/` on `PORT` (3100 by default).

Create the first account from the Sign Up tab. The first account can always be created. Later signups follow `AUTH_ALLOW_SIGNUP` (defaults to true).

The server reads `.env` from the working directory. Values already present in `process.env` always win.

## Environment variables

Names only — never commit or print values. See `.env.example` for comments.

- `HOST`, `PORT`, `DATABASE_PATH`, `UPLOAD_DIR`, `CORS_ORIGIN`, `PUBLIC_URL`
- `JWT_SECRET`, `AUTH_ALLOW_SIGNUP`, `COOKIE_SECURE`
- `PIPELINE_CRON` — cron expression, or `off` to pause. If the env value is `off`, scheduled runs stay paused even when the `app_settings` key `pipeline_cron` has a schedule. A saved DB schedule is used only when the env value is not `off`.
- `PIPELINE_CRON_TZ` — timezone for the scheduler (code default `Australia/Sydney`).
- `AGENT_API_TOKEN`, `AGENT_USER_ID` — if the token is omitted, the server writes one to `data/agent-token.txt` (mode 0600) and logs only the path. With more than one account, set `AGENT_USER_ID`.
- `AI_PROVIDER` — `xai` (default), `openai`, or `gemini`.
- `XAI_API_KEY`, `XAI_BASE_URL`, `XAI_MODEL` (default `grok-4.3`)
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`
- `GEMINI_API_KEY`, `GEMINI_MODEL`
- `FIRECRAWL_API_KEY`
- `NODE_ENV`

Code default if `PIPELINE_CRON` is unset: `0 6 * * *` (6am in `PIPELINE_CRON_TZ`). `.env.example`, `README.md`, and `docs/job-agent.md` match this.

## Token-auth agent API

Send `Authorization: Bearer <token>` or `x-agent-token`. These bind to one user (the sole account, or `AGENT_USER_ID`). Session-cookie routes such as `GET`/`PUT /api/settings/schedule` and `POST /api/pipeline/run` are not available with this token.

- `POST /api/agent/run` — start a pipeline run. JSON body may include `{ "force": true }`. Returns 202 when started; 409 if a run is already in progress; 429 if the 5-minute cooldown is active.
- `GET /api/agent/run/status` — idle, running, completed, or failed, plus a short summary when finished.
- `GET /api/agent/briefing/latest` — latest briefing, recommendations, SEEK links, and `follow_ups_due` (applications to chase today).
- `GET /api/agent/matches` — inbox/shortlist matches. Query: `since`, `min_grade` (`A` or `B`; `B` includes A and B).
- `GET /api/agent/runs/latest/trace` — latest run timeline and decision trail.
- `POST /api/agent/jobs/:id/feedback` — like/dislike (and related feedback) for learning.
- `GET /api/agent/preferences` — public preference profile, including learned memo.

## V2 additions (branch)

Signed-in routes added in the V2 build: `GET`/`PUT /api/user-settings`, `GET /api/home`, `GET`/`POST /api/sources`, `PATCH`/`DELETE /api/sources/:id`, `GET /api/insights`, `POST /api/insights/takeaways`, `GET`/`POST /api/insights/bookmarks`, `DELETE /api/insights/bookmarks/:id`, `POST /api/agent-chat`, `POST /api/agent-chat/apply`, `GET /api/agent-hub`. The chat agent may only propose actions listed in `server/src/lib/agentActions.ts`; add new ones there, with a test, and never one that applies to jobs or contacts anyone.

## House rules

- Keep changes small. After `npm test` and `npm run build` pass, push straight to `main`.
- After any change, append a short entry to `docs/AGENT_LOG.md` in the same commit. Follow the rules and template at the top of that file. A note without proof does not count.
- Never commit or print secrets, API keys, tokens, `.env`, or files under `data/` (including `agent-token.txt`, `railway-agent-token.txt`, and `jwt-secret.txt`).
- Scope every browser API query to the authenticated `user_id`. Do not add automatic job applications.
- Add schema changes as a new numbered migration in `server/migrations/`.
- Update `docs/STATUS.md` and `docs/GAPS.md` when you change behaviour, pause or resume something, or finish a gap.
- Claim a gap in `docs/GAPS.md` (set owner and status) before you start work, so agents do not overlap.

## Secrets

API keys and tokens live in Railway environment variables and in the local `.env` file, which is gitignored. The `data/` directory (including `data/railway-agent-token.txt`, `data/agent-token.txt`, and `data/jwt-secret.txt`) is also gitignored. `.env.example` may list names and placeholders only. Never commit or print key values.
