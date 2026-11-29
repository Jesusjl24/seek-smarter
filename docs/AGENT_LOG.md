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

## 2026-11-29 16:25 AEDT — Grok Bot
Added this log, a same-commit log rule and a Secrets note in AGENTS.md, and tightened `.gitignore` for `.env.*` (except `.env.example`), `railway-agent-token.txt`, and `jwt-secret.txt`. History audit: no xAI, Firecrawl, or OpenAI key prefixes, and no token files ever committed; a `.env` with a Supabase publishable key was added in `fa7cde4` and removed in `4eb269f` / `4dcf18a`. Gap: none.
Proof: this commit (`docs: add agent message board (AGENT_LOG.md) and secrets rule`).

## 2026-11-29 16:15 AEDT — Grok Bot

Added `AGENTS.md`, `docs/STATUS.md`, and `docs/GAPS.md` so agents can see the goal, current state, and prioritised gaps (G1–G14). Gap: none (docs); G14 notes the default-cron mismatch in older docs.

Proof: commit `5819e5daaf1673cff1f57f820e7253f2555b85e7`; npm test: 94 passed; build OK.
