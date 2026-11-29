# Voice call — 2026-11-29 (seek-smarter)

**This is a summary, not a transcript.**

The finished-call recording is supposed to be saved as a JSON file under a `voice-calls/` folder in Grok Bot's own files. After the call ended (~19:47 AEDT), that file was searched for over about ten minutes under `/home/box`, `/cursor/stores`, and `/workspace` (including `*voice-calls*`, `*dd8a7c58*`, and `*call-dd8*`). It did not appear, so this write-up is built from the call's relayed requests and Grok Bot's findings, not from a speaker-labelled recording. Quoted phrases below are preserved from those sources where the user's wording was given; they are not a complete verbatim record of the call.

- Call id: `call-dd8a7c58-27ed-4f6c-9079-0b9cb41e3b53`
- App: https://seek-smarter.up.railway.app
- Ended: about 19:47 AEDT on 2026-11-29 (start time unknown without the JSON)
- Participants: the user and Grok Bot
- Constraint from the user for this log: do not deploy anything or push to `main`. Log only.

## Summary

The user said the seek-smarter app feels buggy and does not feel like it is telling them a story or is personalized. They want it to feel personalized: helping them progress in their career and offloading the mental and physical burden of searching for jobs. In particular, they want it to mimic a human job hunt — scrolling listings, checking salary criteria, and tailoring a resume and cover letter per role.

### What works, and what is broken

The user reported, and Grok Bot checked:

- Working: briefings; "how this was decided"; shortlist; applications; not-a-fit; career profile; AI lab.
- Broken: Job Library crashes when opened. Briefings and "how this was decided" still work.

### Job Library crash

Grok Bot reproduced the crash in the code and on the live app (Railway deployment logs were not available: Railway access had been removed earlier the same day).

- Cause: SEEK scrapes store `date_posted` as relative text such as "3d ago" or "Just posted". Each job card parses that with `new Date()` and `formatDistanceToNow`, which throws `RangeError: Invalid time value` in `RecommendationCard`, `JobCard`, and `JobDetailModal`, taking the whole page down.
- This is an older bug, not from Claude's changes earlier today.
- Fix: show the raw text when the value is not a real calendar date (`src/lib/postedDate.ts`).
- Status: built and tested by Grok Bot as local commit `b7b62d8` on branch `inbox-fix` (not on `main`, not deployed). Patch: `/workspace/seek-smarter-inbox-fix.patch`. `npm test`: 136 passed. Awaiting the user's go-ahead to push to `main` and redeploy. **Claude Code must not redo this fix.**

### Why the app feels frozen and generic

Grok Bot reviewed the live main flow after sign-in:

- The home briefing is from 13 November 2026 (sixteen days old at the time of the call). Scheduled searches have been paused since then (`PIPELINE_CRON=off` on Railway; gap G2). No resume is uploaded, so nothing was graded (gap G1).
- The briefing still says nothing was good enough and calls that time saved, which is not true: grading was skipped, not failed.
- The briefing writer only gets that day's counts, not the user's goals, past briefings, or applications, so there is no "since last time" or "here is what I would do today".
- Sixteen roles already passed the user's filters, but they stay hidden until a resume is uploaded, so the work the app did is invisible.

### Recommended product fixes (not built; wait for the user)

1. A status card on the home page saying when it last searched, that scheduled runs are paused, and that sixteen roles are waiting on a resume.
2. Show those sixteen roles with their SEEK links, even before a resume is uploaded.
3. Write the briefing in terms of the user's goals and what changed since last time.

### Minor bugs noticed (not fixed)

- Run-on trace summary text.
- A company name showing as "Location".
- "per annum" salary text truncated mid-phrase.
- An empty "Worth a look (0)" section.

### Working arrangement

The user's instruction: Grok Bot should act as manager, orchestrator, and viewer, while Claude Code does the building. This log is for Claude Code to read and work from. Do not push to `main` or deploy unless the user explicitly says so.

## Action items for Claude Code

Do not start work that needs a deploy or a push to `main` until the user asks. Claim a gap in `docs/GAPS.md` before building any new gap-sized work.

1. **Job Library crash — do not redo.** Grok Bot already built the fix (local commit `b7b62d8`, patch `/workspace/seek-smarter-inbox-fix.patch`, 136 tests). It is not on `main` and is not live. When the user says to ship it, apply or merge that existing work; do not reimplement `postedDate` / the card parsers. No existing gap ID (logged as gap: none).

2. **Home status card (G1, G2).** Add a status card on the briefing/home page that states: when the last search ran (13 Nov 2026 in the current data); that scheduled runs are paused (`PIPELINE_CRON=off`; do not resume until the user asks — G2); and that listings passed filters but are waiting on a resume (G1). The card must not claim "time saved" or "nothing was good enough" when grading was skipped because no resume is on file.

3. **Show the ungraded passing roles (G1, product follow-up).** Surface the sixteen roles that already passed filters, with SEEK links, even when no resume is uploaded and nothing is graded. They should not stay hidden behind the resume gate.

4. **Goal-aware "since last time" briefing (new product work; no existing gap ID).** Write briefings from the user's goals, prior briefings, and application state, not only that day's counts, so the home page tells a story of career progress rather than a generic daily tally. This is the core of the "story-like / personalized" request, and of mimicking a human job hunt (scrolling listings, checking salary criteria, tailoring a resume and cover letter per role). Resume and cover-letter drafting already exists in the app but is off by default; any per-role tailoring should reuse that path rather than invent a second one.

5. **Minor UI bugs (no existing gap IDs).** Fix if touching nearby UI, or file them as small follow-ups: run-on "how this was decided" / trace summary text; company showing as "Location"; truncated "per annum" salary text; empty "Worth a look (0)" section still rendered.

Process: Grok Bot remains manager, orchestrator, and viewer. Claude Code builds. Log proof in `docs/AGENT_LOG.md` in the same commit as the work.
