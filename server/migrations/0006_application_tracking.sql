ALTER TABLE jobs ADD COLUMN applied_at TEXT;
ALTER TABLE jobs ADD COLUMN follow_up_at TEXT;
CREATE INDEX IF NOT EXISTS application_events_user_job ON application_events(user_id, job_id, created_at DESC);
CREATE INDEX IF NOT EXISTS jobs_user_follow_up ON jobs(user_id, follow_up_at);
