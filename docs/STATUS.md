# Status

Last updated: 2026-11-29.

Live app: https://seek-smarter-production.up.railway.app
Repo: https://github.com/Jesusjl24/seek-smarter (`main`)

## What works today

Verified against the code on `main` (0ad036e), plus the branch work marked below:

- Local signup/login (httpOnly session cookie) and account deletion. Data is scoped by `user_id`. A guest demo path exists in the UI and is isolated from the signed-in API.
- Saved SEEK searches (defaults: Digital Transformation Lead, Operations Manager, CRM Manager, in Sydney / Australia, $140k floor) run through the pipeline in `server/src/lib/pipeline.ts`.
- Saved searches can be added, edited (name, titles, locations, salary floor), paused, and deleted from Career Profile (`PATCH`/`DELETE /api/search-profiles/:id`). Deleting a search keeps the jobs it found. The schedule and "Run now" buttons now show an error instead of failing silently.
- Firecrawl scrapes SEEK when a key is present, with retries for 429/5xx and a stagger between searches. Without a key, the scraper makes a best-effort direct request and reports likely blocking.
- Deterministic filters drop contract/temp/casual roles and listings below the salary floor, and can drop excluded titles and industries when those are set. Each drop is explained in plain language.
- When a resume is on file, xAI `grok-4.3` (by default) grades each passing job, writes why-apply, risks, and a chance estimate, and records evidence and criteria. Grades use the policy thresholds (default A at 80, B at 75). Like/dislike feedback and a learned-preferences memo can adjust later scores.
- Without a resume, the matcher records a skip and does not grade (`Upload a resume before scoring jobs` / “no resume is on file yet”).
- A daily briefing is written to the database and shown as the app home (`/`). Each item includes grade, why-apply, and a SEEK listing link (`server/src/lib/jobUrl.ts`).
- A run timeline (`/run`) and a per-job decision trail (`/run/jobs/:jobId`) explain scout, filter, matcher, skeptic, learner, and briefer stages.
- Users can like or dislike jobs, restore auto-hidden low-fit jobs, delete a resume upload, and move jobs between inbox, shortlist, not-a-fit, and later stages (applied, screening, interview, offer, and related statuses).
- Applications page (`/applications`, G7): moving a job to Applied (from any page, including the briefing's Applied button) records today's date and a follow-up seven days later; every stage change, note, and follow-up is kept as history in `application_events`. Follow-ups due today or earlier are listed first, counted in the sidebar, flagged on the briefing, and returned as `follow_ups_due` by `GET /api/agent/briefing/latest`. Closing an application (rejected or withdrawn) clears its follow-up. Migration `0006_application_tracking.sql` adds `jobs.applied_at` and `jobs.follow_up_at`; existing applied jobs start with no dates until the user sets them.
- Resume and cover-letter drafting exists but is off by default. When enabled, the pipeline drafts at most three A-grade packages per run and leaves them pending. It never applies.
- Token-auth agent API can start a run, read status, the latest briefing, matches, the latest trace, preferences, and post job feedback.
- Integrations health is exposed at `GET /api/health/integrations`.
- Resume upload fixed (G25, branch): the server now reads the real text from PDF (pdfjs-dist), Word .docx (mammoth 1.13.0), or text files (`server/src/lib/resumeText.ts`). The AI adds skills, titles, and a summary when a key is set; without one the text alone is saved, which is enough for grading. Before this, upload sent base64 bytes to the AI and failed outright without a key, so a resume could not be uploaded on the live server. Scanned PDFs with no text layer get a clear message. `npm run build` now type-checks the frontend too.
- Call bugs fixed (G24, branch): the SEEK parser no longer takes field labels ("Location", "Salary") or a place line as the company, while keeping employers like "NSW Health"; salary text keeps its full unit ("per annum + super", "$150k"). The briefing hides an empty "Worth a look" section and only says "time saved" when roles were actually graded; otherwise it says why nothing was graded. Skip reasons in briefing and trace summaries read as separate sentences. Jobs already stored keep their old values until SEEK is scraped again.
- Agent chat (G23, branch): a floating "Ask your agent" chat on every signed-in screen, with an agent switcher, a banner showing which screen it's looking at, and quick prompts. `POST /api/agent-chat` answers from a compact snapshot of the user's own workspace in their tone; with no AI key it still understands common commands. The agent can only PROPOSE changes from a whitelist (`server/src/lib/agentActions.ts`: salary floor, freshness, work modes, target titles, pausing SEEK or a saved search, SEEK frequency, theme, tone); each change is applied only when the user taps Apply (`POST /api/agent-chat/apply`). It never applies to jobs. Career Profile → Agents (`GET /api/agent-hub`) shows the built-in agent's status and how to connect your own agent through the token API, including when it last used it; chatting with an external agent in the widget is a stub (`src/lib/agents.ts`).
- Insights (G22, branch): `/insights` and a two-card "Market pulse" strip on Home. Built only from the user's own collected jobs (last 90 days, `server/src/lib/market.ts`): median and middle-half advertised salary against the floor and ideal band, roles found per week, skills mentioned in ads against the resume, and repeat employers, each with its sample size (under 3 samples shows "not enough data"). Category filters follow the user's target titles. Agent takeaways are written from the numbers in the user's tone; "Rewrite with AI" asks the AI to rephrase only those aggregates and falls back to the scripted version. Takeaways can be bookmarked (migration 0010) and sent to the agent chat ("Discuss with Agent").
- Sources (G21, branch): a `SourceAdapter` registry (`server/src/lib/sources/`) with SEEK as the built-in adapter, per-user source settings (migration 0009, `jobs.source`), and a Sources panel in Career Profile. Pausing SEEK stops its searches and hides its roles from Home; its frequency (every scheduled run, weekly, manual) gates scheduled runs per user. Other sites (Indeed, careers pages) can be saved but stay "not active" until an adapter is built. See `docs/job-agent.md`.
- Home (G20, branch): `/` is now Home; the briefing moved to `/briefing`. Home shows a time-of-day greeting, week of the search, a "since your last check-in" pulse (`GET /api/home`; check-ins tracked in `users.last_seen_at`, migration 0008), match cards with animated score rings and per-factor bars, and a collapsible Radar: salary floor, unlisted-salary toggle, target titles, posted-within, work modes, and four priority weights that re-rank matches instantly from the grader's stored criteria (no AI call). Floor, titles, and work modes save to preferences and so also shape the next search; the rest saves to user settings. Roles that passed the filters but are ungraded (no resume) are shown, not hidden.
- Personalization (G19, branch): five themes (Morning Linen, Midnight Studio, Botanical Calm, Sunset Editorial, Crisp Mono), Airy/Compact density, and Warm/Direct assistant tone, chosen in Career Profile → Personalization. Saved per user via `GET`/`PUT /api/user-settings` (migration 0007), cached in the browser so the theme paints on first load. Tone is passed to the briefing writer.
- Only the first (owner) account gets the owner's titles, salary floor, goals, and Sydney searches (G11). Later accounts start empty, with no saved searches and no work-type filter. Contract, temp, and casual roles are dropped by default for everyone (including an empty work-type list) and are only kept when the user explicitly selects a contract, temp, or casual work type. The briefing page shows a setup checklist (resume, target roles, a saved search) from `GET /api/setup-status`, and the empty state now says when the schedule is paused instead of promising a 6am run.
- Scheduled runs (when resumed) isolate each account, so one failure no longer stops the others, and they share one per-user lock with "Run now" and `POST /api/agent/run`. A second signed-in "Run now" while one is running returns 409. The scheduler logs its expression and timezone when it starts.
- API hardening (G15): request bodies can only write real, non-ownership columns; job ownership is checked on matches, artifacts, documents, and packages; package approval is read from the database; statuses are validated; only the owner (first) account can change the schedule; security headers are on; failed logins are limited (10 per email, 30 per IP, per 15 minutes; the IP is the last, proxy-added `x-forwarded-for` entry and the limiter remembers at most 10,000 keys); uploads only render inline for PDF and text. Saving the Career Profile works again (it used to fail with a SQLite bind error because the drafts switch was sent as a boolean).

## Scheduled runs are paused

`PIPELINE_CRON=off` is set on Railway. In `server/src/cron.ts` that env value always pauses the scheduler, even if Settings has saved a cron expression in the `app_settings` `pipeline_cron` key.

Manual runs still work: Settings → “Run now”, signed-in `POST /api/pipeline/run`, or token-auth `POST /api/agent/run`.

To resume scheduled runs:

1. Set `PIPELINE_CRON` back. The Railway env was previously `0 * * * *`. The app’s effective schedule was 6am Sydney (`0 6 * * *` in `Australia/Sydney`), which is also the code default and the Settings default if no DB value is stored. If `app_settings` already has a schedule, that value is used once the env is no longer `off`.
2. Redeploy so the new env is picked up.

Do not resume until the user asks.

## Current blocker

No resume is uploaded, so nothing is graded or ranked. The last run on 13 November 2026 found CRM, digital, and operations roles paying up to about $203k, but it could not score them against the user’s background.

## Merged from branch `ccr-12a9546a-jhy1y6` (on `main`, not yet deployed)

These came from Claude's branch and are merged to `main` with Grok Bot's review fixes. They are **not live** on Railway until it redeploys from `main` (auto-deploy appears off):

- G15 security fixes and the Career Profile save fix.
- G12/G16 scheduler isolation and tests.
- G17 saved-search edit and delete; G18 title exclusions.
- G11 per-account defaults and the setup checklist.
- G7 Applications page and follow-ups (needs migration 0006, which runs on startup).
- G10 Telegram panels removed; G14 schedule docs corrected.
- Review fixes: contract/temp/casual roles stay excluded by default (empty work-type list = permanent only); agent-log times corrected; the login limiter uses the proxy-added client IP and caps its memory.

## Recent releases on main

- `95168d2` — explainable traces (named script and agent stages, per-job decision trails).
- `85609ba` — contract-reason fix (drop explanations use the wording that triggered them).
- `e078463` — learn-and-delete (delete uploads, SEEK links, like/dislike learning loop).
- `0ad036e` — `PIPELINE_CRON=off` pauses scheduled runs regardless of the saved schedule.
