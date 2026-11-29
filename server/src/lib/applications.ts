import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";

/** Stages where an application is in flight and a follow-up makes sense. */
export const ACTIVE_STAGES = [
  "applied",
  "screening",
  "interview",
  "final_interview",
  "offer",
];
/** Stages that end an application, so any follow-up is cleared. */
const CLOSED_STAGES = [
  "rejected",
  "withdrawn",
  "not_fit",
  "inbox",
  "shortlist",
];
export const DEFAULT_FOLLOW_UP_DAYS = 7;

const STAGE_LABELS: Record<string, string> = {
  inbox: "Inbox",
  shortlist: "Shortlist",
  not_fit: "Not a fit",
  applied: "Applied",
  screening: "Screening",
  interview: "Interview",
  final_interview: "Final interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
export const stageLabel = (status: string) => STAGE_LABELS[status] || status;

/** Today's calendar date (YYYY-MM-DD) in the given timezone. */
export function localDate(
  timeZone = "Australia/Sydney",
  at = new Date(),
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-11-25" → "25 Nov 2026", for history notes people read. */
export function humanDate(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function addEvent(
  db: Database.Database,
  userId: string,
  jobId: string,
  eventType: string,
  note: string | null,
) {
  db.prepare(
    "INSERT INTO application_events(id,user_id,job_id,event_type,note,created_at) VALUES(?,?,?,?,?,?)",
  ).run(randomUUID(), userId, jobId, eventType, note, new Date().toISOString());
}

/**
 * Apply a status change to the tracking fields and history. Call after the status has
 * been written. Moving into Applied stamps today's date and a default follow-up; closing
 * an application clears its follow-up.
 */
export function recordStatusChange(
  db: Database.Database,
  userId: string,
  jobId: string,
  previous: string | null,
  next: string,
  today: string,
) {
  if (previous === next) return;
  addEvent(
    db,
    userId,
    jobId,
    "status_change",
    `${stageLabel(previous || "inbox")} → ${stageLabel(next)}`,
  );
  if (ACTIVE_STAGES.includes(next)) {
    db.prepare(
      "UPDATE jobs SET applied_at=coalesce(applied_at,?), follow_up_at=coalesce(follow_up_at,?) WHERE id=? AND user_id=?",
    ).run(today, addDays(today, DEFAULT_FOLLOW_UP_DAYS), jobId, userId);
  } else if (CLOSED_STAGES.includes(next)) {
    db.prepare(
      "UPDATE jobs SET follow_up_at=NULL WHERE id=? AND user_id=?",
    ).run(jobId, userId);
  }
}

export function followUpsDue(
  db: Database.Database,
  userId: string,
  today: string,
): number {
  return (
    db
      .prepare(
        `SELECT count(*) n FROM jobs WHERE user_id=? AND follow_up_at IS NOT NULL AND follow_up_at<=? AND pipeline_status IN (${ACTIVE_STAGES.map(() => "?")})`,
      )
      .get(userId, today, ...ACTIVE_STAGES) as { n: number }
  ).n;
}

export function listEvents(
  db: Database.Database,
  userId: string,
  jobId: string,
) {
  return db
    .prepare(
      "SELECT id,event_type,note,created_at FROM application_events WHERE user_id=? AND job_id=? ORDER BY created_at DESC, rowid DESC",
    )
    .all(userId, jobId);
}
