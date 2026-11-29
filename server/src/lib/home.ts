import type Database from "better-sqlite3";
import type { Config } from "../config.js";
import { decodeRow } from "../db.js";
import { seekUrl } from "./jobUrl.js";
import { dislikedJobIds } from "./preferences.js";
import { ACTIVE_STAGES, followUpsDue, localDate } from "./applications.js";
import { getUserSettings } from "./userSettings.js";
import { enabledSourceKeys } from "./sources/store.js";

/** A new visit starts a new check-in only after this gap, so reloads keep the same "since" baseline. */
export const CHECK_IN_GAP_MS = 30 * 60 * 1000;
const DEFAULT_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Record a visit and return the moment the previous check-in started.
 * First ever visit: look back a week.
 */
export function recordCheckIn(
  db: Database.Database,
  userId: string,
  now = new Date(),
): string {
  const row = db
    .prepare("SELECT last_seen_at,previous_seen_at FROM users WHERE id=?")
    .get(userId) as
    | { last_seen_at: string | null; previous_seen_at: string | null }
    | undefined;
  const nowIso = now.toISOString();
  const lookback = new Date(now.getTime() - DEFAULT_LOOKBACK_MS).toISOString();
  const last = row?.last_seen_at ? new Date(row.last_seen_at).getTime() : null;
  if (last === null || now.getTime() - last > CHECK_IN_GAP_MS) {
    // A new check-in: everything since the previous visit (or a week, the first time) counts as new.
    const baseline = row?.last_seen_at || lookback;
    db.prepare(
      "UPDATE users SET previous_seen_at=?,last_seen_at=? WHERE id=?",
    ).run(baseline, nowIso, userId);
    return baseline;
  }
  db.prepare("UPDATE users SET last_seen_at=? WHERE id=?").run(nowIso, userId);
  return row?.previous_seen_at || lookback;
}

const count = (db: Database.Database, sql: string, ...args: unknown[]) =>
  (db.prepare(sql).get(...args) as { n: number }).n;

export function buildHome(
  db: Database.Database,
  config: Config,
  userId: string,
  now = new Date(),
) {
  const since = recordCheckIn(db, userId, now);
  const today = localDate(config.pipelineCronTimezone, now);
  const prefs = decodeRow(
    db
      .prepare("SELECT * FROM candidate_preferences WHERE user_id=?")
      .get(userId),
  ) as
    | {
        salary_min: number | null;
        target_titles: string[];
        work_arrangements: string[];
        policy_strong: number;
        policy_review: number;
      }
    | undefined;
  const hidden = new Set(dislikedJobIds(db, userId));
  const rows = db
    .prepare(
      `SELECT j.id,j.title,j.company,j.location,j.salary_range,j.work_type,j.work_arrangement,j.date_posted,j.date_scraped,
              j.job_url,j.seek_job_id,j.pipeline_status,j.source,
              m.grade,m.match_score,m.why_apply,m.risks,m.criteria_json,m.scored_at
       FROM jobs j LEFT JOIN job_matches m ON m.job_id=j.id AND m.user_id=j.user_id
       WHERE j.user_id=? AND j.pipeline_status IN ('inbox','shortlist')
       ORDER BY j.date_scraped DESC LIMIT 300`,
    )
    .all(userId) as Array<Record<string, unknown> & { id: string }>;
  const enabled = new Set(enabledSourceKeys(db, userId));
  const pausedSourceJobs = rows.filter(
    (r) => !enabled.has(String(r.source)),
  ).length;
  const matches = rows
    .filter((r) => !hidden.has(r.id) && enabled.has(String(r.source)))
    .map((r) => {
      const decoded = decodeRow(r) as Record<string, unknown> & {
        id: string;
        date_scraped: string;
        criteria_json?: unknown;
      };
      return {
        ...decoded,
        job_url: seekUrl(decoded as Parameters<typeof seekUrl>[0]),
        criteria: decoded.criteria_json || null,
        criteria_json: undefined,
        is_new: decoded.date_scraped > since,
      };
    });
  const firstJob = db
    .prepare("SELECT min(date_scraped) d FROM jobs WHERE user_id=?")
    .get(userId) as { d: string | null };
  const lastRun = db
    .prepare(
      "SELECT max(started_at) d FROM run_traces WHERE user_id=? AND status='completed'",
    )
    .get(userId) as { d: string | null };
  const resume = db
    .prepare("SELECT raw_text FROM resume_profile WHERE user_id=?")
    .get(userId) as { raw_text: string } | undefined;
  return {
    now: now.toISOString(),
    since,
    search_started_at: firstJob.d,
    last_run_at: lastRun.d,
    has_resume: !!resume?.raw_text?.trim(),
    pulse: {
      new_roles: count(
        db,
        "SELECT count(*) n FROM jobs WHERE user_id=? AND date_scraped>? AND pipeline_status IN ('inbox','shortlist')",
        userId,
        since,
      ),
      new_top_matches: count(
        db,
        "SELECT count(*) n FROM job_matches m JOIN jobs j ON j.id=m.job_id WHERE m.user_id=? AND m.scored_at>? AND m.grade='A' AND j.pipeline_status IN ('inbox','shortlist')",
        userId,
        since,
      ),
      new_good_matches: count(
        db,
        "SELECT count(*) n FROM job_matches m JOIN jobs j ON j.id=m.job_id WHERE m.user_id=? AND m.scored_at>? AND m.grade='B' AND j.pipeline_status IN ('inbox','shortlist')",
        userId,
        since,
      ),
      application_moves: count(
        db,
        "SELECT count(*) n FROM application_events WHERE user_id=? AND created_at>? AND event_type='status_change'",
        userId,
        since,
      ),
      follow_ups_due: followUpsDue(db, userId, today),
      active_applications: count(
        db,
        `SELECT count(*) n FROM jobs WHERE user_id=? AND pipeline_status IN (${ACTIVE_STAGES.map(() => "?")})`,
        userId,
        ...ACTIVE_STAGES,
      ),
    },
    preferences: {
      salary_min: prefs?.salary_min ?? null,
      target_titles: prefs?.target_titles ?? [],
      work_arrangements: prefs?.work_arrangements ?? [],
      policy_strong: prefs?.policy_strong ?? 80,
      policy_review: prefs?.policy_review ?? 75,
    },
    radar: getUserSettings(db, userId).radar,
    paused_source_jobs: pausedSourceJobs,
    matches,
  };
}
