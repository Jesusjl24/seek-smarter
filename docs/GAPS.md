# Gaps

Claim a gap before you work on it: set **Owner** to yourself and **Status** to `in progress`. When you finish, set status to `done` and update `docs/STATUS.md`. Default owner is unassigned unless noted.

## Prioritised gaps

| ID | Gap | Why it matters | Definition of done | Owner | Status |
| --- | --- | --- | --- | --- | --- |
| G1 | No resume is uploaded, so the matcher cannot grade or rank listings. | The rest of the pipeline is waiting on this. The 13 Nov 2026 run found roles up to about $203k but could not score them. | A resume is uploaded (app or chat), a forced `POST /api/agent/run` completes, and graded picks are returned with grade, why-apply, and SEEK link. | user | blocked on user |
| G2 | Scheduled pipeline runs are paused (`PIPELINE_CRON=off` on Railway). | Nothing scrapes or grades on its own. Manual runs still work. | The user asks to resume; env is set back (see `docs/STATUS.md`) and the service is redeployed; logs show the scheduler starting rather than “paused”. | unassigned | paused, wait for user |
| G3 | The briefing is in-app only. It is not emailed, pushed, or otherwise delivered to the user. | The product goal is to hand over top picks each morning without the user remembering to open the app. | The user receives the latest briefing out of band (email is the intended first channel) after a run, with an unsubscribe/off switch. | unassigned | open |
| G4 | Feedback learning is implemented and unit-tested, but it has not been tried on real likes and dislikes. | We do not yet know whether grades move toward what the user actually wants. | The user rates a set of real jobs; a later run’s scores/memo visibly reflect that feedback; any misses are noted in STATUS. | unassigned | open |
| G5 | Filters are incomplete: no industry or employer exclusions have been named, so `excluded_industries` is empty. Title exclusions are also unused. The Settings form already supports excluded titles and industries. | Off-target listings will get through until the user names what to skip. | The user (or an agreed list) fills exclusions; a run drops matching jobs with a clear industry/title reason. | unassigned | open |
| G6 | Sourcing is SEEK-only. There is no LinkedIn or company careers-page scraper in the code. | Some senior roles will be missed. | At least one additional source can be searched, deduped against existing jobs, and included in traces and the briefing, without breaking SEEK. | unassigned | open |
| G7 | Application tracking is only a status bucket. Jobs can be moved to applied, screening, interview, final interview, offer, rejected, or withdrawn, and notes can be saved, but there are no applied dates, follow-up reminders, or outcome history. | After “apply”, the app does not help the user follow up or review how recommendations turned out. | A user can record applied-on and follow-up dates, see what is due, and capture an outcome, all scoped to their account. | unassigned | open |
| G8 | The product is still a single-operator prototype, even though signup and `user_id` scoping already exist. It is not ready for 5–10 test users. | Inviting others would give them the owner’s search defaults (see G11), a single agent-token binding, and no per-user delivery or hardening. | A new tester can sign up, set their own resume, preferences, and searches, and see only their own data. Owner defaults are not applied blindly (G11). `AGENT_USER_ID` is set when more than one account exists. Basic per-user run caps exist. | unassigned | open |
| G9 | Swap grading from hosted xAI `grok-4.3` to a private open-source model (for example Gemma 4 26B/31B or Qwen) on the user’s VPS, behind an OpenAI-compatible endpoint, with model, endpoint, and prompts configurable. | The user wants privacy and the ability to tweak the model. **On hold** until the prototype is solid. The existing `AI_PROVIDER=openai` plus `OPENAI_BASE_URL` / `OPENAI_MODEL` path is the likely hook; do not build a new provider until this is unpaused. | On request: the VPS serves an OpenAI-compatible API; the app points at it via config (no hardcoded keys in the repo); grading prompts are documented and editable; a comparison run against current grades is recorded. | unassigned | on hold |

## Found in the code

These came from reading the repo, not from the product backlog above.

| ID | Gap | Why it matters | Definition of done | Owner | Status |
| --- | --- | --- | --- | --- | --- |
| G10 | Telegram delivery is a UI stub. The assistant snapshot hardcodes `telegram: { connected: false, events: [] }`. There is no backend sender. | It looks like a delivery channel but cannot notify the user. Treat G3 (email/push) as the briefing-delivery work unless someone explicitly builds Telegram. | Either implement a real, opt-in Telegram path, or hide/remove the empty Telegram panels so they do not look connected. | unassigned | open (found in code) |
| G11 | `ensureOwnerDefaults` in `server/src/lib/ownerDefaults.ts` seeds every new account with the owner’s titles, $140k floor, Sydney searches, and goals. | A tester who signs up would search for the owner’s roles until they notice. This blocks a truthful G8. | New accounts get empty or generic preferences, or an explicit onboarding step, and never inherit another person’s search profile. Existing owner data is unchanged. | unassigned | open (found in code) |
| G12 | There is no test for `server/src/cron.ts`. In particular, nothing asserts that `PIPELINE_CRON=off` returns early and ignores a `pipeline_cron` row in `app_settings`. | That pause behaviour is a production safety switch with no regression coverage. | A unit test covers `off` in env (pause despite a DB schedule), `off` in the DB when env is a valid expression, invalid expressions, and a valid schedule starting a task (without actually running the pipeline). | unassigned | open (found in code) |
| G13 | `SECURITY_TODO.md` lists hardening still needed before a public or multi-user install: HTTPS / `COOKIE_SECURE`, a strong injected `JWT_SECRET`, disable signup after intended accounts, rate limits and a spend quota, password reset, token rotation, and security headers. | Fine for a private owner install; not fine for G8 testers on a public URL. | The checklist in `SECURITY_TODO.md` is either done or explicitly accepted with a written residual risk in STATUS. | unassigned | open (found in code) |
| G14 | Docs disagree on the default schedule. `server/src/config.ts` defaults to `0 6 * * *` in `Australia/Sydney`. `.env.example`, `README.md`, and `docs/job-agent.md` still say the default is hourly (`0 * * * *`). | Agents and operators can resume or configure the wrong cadence. | Those three files match `config.ts`, and this row can be closed. | unassigned | open (found in code) |

## Suggested build order for the prototype

1. **G1** — upload a resume and complete one graded run. This unblocks evaluation of everything else.
2. **G8** (with **G11**, and enough of **G13** to be safe) — make a new tester’s account genuinely their own before inviting people.
3. **G3** — deliver the briefing (email first; do not lean on the Telegram stub in G10).
4. **G4** — prove learning on real feedback.
5. Then G5 (exclusions), G2 (resume scheduled runs when the user asks), G7 (application follow-up), G6 (more sources), and G9 only when the user takes the model swap off hold.

G12 and G14 are small and can be done alongside nearby work.
