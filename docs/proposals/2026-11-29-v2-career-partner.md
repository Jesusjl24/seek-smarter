# Proposal: Seek Smarter v2, a personal career partner

Status: **proposal, not approved.** Written by Claude on 2026-11-29 from the user's answers to two rounds of questions. Nothing here is built yet. Do not start building until the user approves it (or approves a phase).

## What the user asked for

The app feels buggy, and it does not feel personal or like it is moving their career forward. Their answers:

| Question | Answer |
| --- | --- |
| Who is it for? | The user first, then a few testers. |
| What does "career accelerating" mean? | All of it, about equally: land a better role, apply with less effort, and grow the career. |
| How much should it do? | Each user decides whether the agent drafts a tailored resume and/or cover letter. It never applies. |
| Where is it used? | The web app. |
| Rebuild or rework? | Rework the current app. |
| Why does it feel generic? | All four: it doesn't know them, there's no sense of progress, there's no clear next step, and it isn't market-aware. |
| Job sources | SEEK only, done well. |
| How it learns about them | A guided interview at the start, plus the resume, editable afterwards. |

## The idea in one paragraph

Today the app is a pipeline with a dashboard on top: it scrapes, filters, grades, and reports counts. v2 turns it into a **career partner with a memory**. It interviews you once and keeps a living career profile. Every day it does what a good recruiter would do with that profile: read the new SEEK listings, check them against your criteria and salary, and pick the few worth your time. It explains each pick in terms of *your* background and goals, and prepares the application material if you've asked it to. Then it opens with a short plan for today and a running story of how the search is going. Everything you see is about you: your goals, your progress, your next step, and your market.

## The four fixes, mapped to what feels wrong

### 1. "It doesn't know me" → a career profile built by interview

- **Onboarding interview** (web chat, about 10 minutes, can be paused): background and achievements, strengths with evidence, the roles you want next and why, why you're moving, salary floor and ideal band, location and work type, dealbreakers, and employers or industries to avoid. It reads your resume first, so it asks about gaps instead of making you retype.
- The interview produces a **Career Story**: a one-page summary in plain English (who you are, what you're aiming for, your strongest evidence) that you approve and can edit at any time.
- Every agent uses it. The matcher grades against the Career Story, not just the resume text, and each why-apply note must cite a specific piece of your evidence ("your CRM migration at X maps to their Salesforce rollout").
- Likes, dislikes, and application outcomes keep updating it. When the app learns something, it tells you what changed ("I'm now ranking public-sector roles lower because you passed on four").

### 2. "No sense of progress" → home is the story of your search

- The home page opens with **where your search stands**, for example: "Week 3 of your search. 41 roles reviewed, 6 shortlisted, 3 applications out, 1 interview on Thursday."
- **Since last time**: what's new since you last opened the app (new roles, replies you logged, follow-ups that came due).
- A **weekly review** every Monday: what happened, what's working (which kinds of roles get responses), and one suggested adjustment.
- The tone stays calm and factual: no streaks, badges, or pressure. The app is for someone with high cognitive load.

### 3. "No clear next step" → a plan for today

- At the top of home: **at most three actions, in order**, each one tap away. For example: "1. Apply to Head of CRM at Harbour Bank: draft ready, review it (5 min). 2. Follow up with Coastal Health: it's been 7 days. 3. Two new roles to look at."
- If there is nothing worth doing, it says so and why ("No new roles met your $140k floor today"). It never says "time saved" when grading was skipped.
- Setup problems appear as a plan item, not a wall of status ("Upload your resume so I can grade the 16 roles waiting").

### 4. "Not market-aware" → a market view from SEEK data

Built from the listings the app has already collected, kept over time:

- **Salary bands** for each target title: what advertised salaries actually are, compared with your floor and ideal band. It shows the sample size, because many SEEK ads have no salary.
- **Demand**: how many matching roles appear each week, and whether that's rising or falling.
- **Skills in demand**: skills and tools that keep showing up in your target roles, compared with your profile. These are your skill gaps, with suggestions for how to talk about adjacent experience.
- **Who's hiring**: employers that post your kind of role repeatedly.
- Being honest about limits: this is only SEEK, and only what the app has seen. Every number says what it's based on.

## The per-role workflow: "mimic a human job hunt"

Each role gets a single **role page** that walks through what a person would do:

1. **Read**: the listing, cleaned up, with the SEEK link.
2. **Check fit**: grade, why it fits *you* (with cited evidence), risks, salary against your band, and the dealbreaker checks.
3. **Decide**: shortlist, pass (with a one-tap reason, which teaches the app), or apply.
4. **Prepare**: draft a tailored resume and/or cover letter, following your drafting setting (below). Drafts go through the existing truth check and stay pending until you approve them.
5. **Apply yourself** on SEEK, then tap "I applied". This starts the follow-up tracking that already exists.
6. **Track**: stage, dates, notes, and follow-ups (the Applications work, kept).

**Drafting setting** (per user, overridable per role), set separately for the resume and the cover letter:

- **Off**: never draft.
- **Ask me**: offer a "Draft it" button on each role.
- **Auto for top picks**: draft automatically for A-grade roles, at most three a day, all pending your approval.

The app never submits an application.

## Simpler app: four areas instead of eleven pages

| v2 area | Replaces |
| --- | --- |
| **Home**: today's plan, where things stand, since last time | Briefing, Today, Assistant activity |
| **Roles**: one list with filters (new / shortlisted / passed), each opening a role page with its "why" built in | Job library, Shortlist, Not a fit, How this was decided, job decision trail |
| **Applications**: stages, dates, follow-ups, history | Applications (kept), the pipeline counts in the sidebar |
| **Me**: Career Story, preferences, saved searches, drafting setting, market view, documents | Career profile, Documents, AI Lab |

The guest demo stays, rebuilt on the same four areas.

## Phase 0 first: make it solid

The user said the app feels buggy. None of the new features matter if pages crash, so this comes first:

- Ship the **Job Library crash fix** Grok already built (`date_posted` stored as "3d ago"). Grok needs to push its `inbox-fix` branch.
- **Clean scraped data at the source**: turn relative dates into real dates, fix company names being picked up as "Location", stop salary text being cut off mid-phrase, and add fixture tests using real SEEK pages.
- Fix the known UI bugs: run-on trace text, the empty "Worth a look (0)", and the "time saved" message.
- **End-to-end smoke tests** (Playwright) for sign-up, onboarding, home, a role page, drafting, and applications, run on every change so a page can't break silently again.
- **A staging environment** on Railway, so changes are checked on a real deploy before `main`.
- Fix the existing frontend type errors and turn on type-checking for the UI in `npm run build`. Today only the server is type-checked, which is how some of these bugs got through.
- User actions to unblock: upload a resume (G1) and decide when to resume scheduled runs (G2).

## What stays from today

SEEK scraping (Firecrawl), the deterministic filters, AI grading with the skeptic check, decision trails, like/dislike learning, accounts and per-user data isolation, the security fixes, the drafting and truth-check path, and the application tracker. v2 reworks how these are presented and adds a profile, a planner, and a market view on top. It is not a rewrite.

## New pieces under the hood

- `career_profile` table: structured fields plus the approved Career Story text, with a version history.
- **Interviewer agent**: runs onboarding and short "check-in" questions later (for example after a rejection).
- **Planner agent**: builds the daily plan from new roles, drafts, follow-ups, and setup gaps.
- **Writer agent**: writes the home story using the profile, previous briefings, and application state, not just that day's counts.
- `market_snapshots`: weekly aggregates of salary, volume, skills, and employers per target title.
- AI cost guard: a per-user daily cap on AI calls (needed before testers; see G13).

## Order of work

Each phase is usable on its own and goes to the user for review before the next starts.

1. **Phase 0, Stabilise**: the list above.
2. **Phase 1, Knows me**: onboarding interview, Career Story, and matcher and why-apply grounded in your evidence.
3. **Phase 2, Today and the role page**: the new Home (plan, status, since last time), Roles, role pages, and the drafting setting.
4. **Phase 3, Market and progress**: the market view and the weekly review.
5. **Phase 4, Ready for testers**: invite-only signup, password reset, AI cost caps, per-user schedules, and the rest of `SECURITY_TODO.md` (G8, G13).

Email delivery (G3) and other job sources (G6) stay parked, because the user chose web-first and SEEK-only.

## How we'll know it works

- You know what to do within 30 seconds of opening the app.
- Every top pick's why-apply cites something specific from your profile.
- No page crashes in the smoke tests, and no unexplained empty states.
- After two weeks of real use: you've applied to more roles you're genuinely happy with, follow-ups aren't missed, and the weekly review matches how the search actually feels.

## Open questions for the user

1. **Interview style**: typed chat only, or should voice be an option later?
2. **AI spend**: what's an acceptable monthly AI cost for your own use? This sets how much drafting and how many re-grades run.
3. **Default drafting setting** for you: Off, Ask me, or Auto for top picks?
4. **Working arrangement**: keep Grok as manager and reviewer and Claude as builder, with Phase 0 work going through a staging deploy before `main`?
