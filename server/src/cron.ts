import cron from "node-cron";
import type { ScheduledTask } from "node-cron";
import type Database from "better-sqlite3";
import type { Config } from "./config.js";
import { RunInProgressError, runExclusive } from "./lib/agentRun.js";
import { shouldRunScheduled } from "./lib/sources/store.js";

let currentTask: ScheduledTask | null = null;

const setting = (db: Database.Database, key: string) =>
  (
    db.prepare("SELECT value FROM app_settings WHERE key=?").get(key) as
      | { value: string }
      | undefined
  )?.value;

/** Work out what the scheduler should do, without starting anything. */
export function resolveSchedule(
  db: Database.Database,
  config: Config,
):
  | { action: "paused"; reason: string }
  | { action: "invalid"; expression: string }
  | { action: "schedule"; expression: string; timezone: string } {
  if (String(config.pipelineCron).toLowerCase() === "off")
    return { action: "paused", reason: "PIPELINE_CRON=off" };
  const expression = setting(db, "pipeline_cron") || config.pipelineCron;
  if (String(expression).toLowerCase() === "off")
    return { action: "paused", reason: "schedule set to off in settings" };
  if (!cron.validate(expression)) return { action: "invalid", expression };
  const timezone =
    setting(db, "pipeline_timezone") ||
    config.pipelineCronTimezone ||
    "Australia/Sydney";
  return { action: "schedule", expression, timezone };
}

/**
 * One scheduled run for every account. Each user is isolated: a failure or an
 * already-running manual run for one user never stops the others.
 */
export async function runScheduledForAllUsers(
  db: Database.Database,
  config: Config,
  run: typeof runExclusive = runExclusive,
) {
  const users = db
    .prepare("SELECT id FROM users ORDER BY created_at")
    .all() as Array<{ id: string }>;
  const outcome = { completed: 0, skipped: 0, failed: 0 };
  for (const user of users) {
    const due = shouldRunScheduled(db, user.id);
    if (!due.run) {
      outcome.skipped++;
      continue;
    }
    try {
      await run(db, config, user.id, false);
      outcome.completed++;
    } catch (error) {
      if (error instanceof RunInProgressError) {
        outcome.skipped++;
        continue;
      }
      outcome.failed++;
      console.error(
        `[pipeline] scheduled run failed for one account: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  return outcome;
}

export function startCron(db: Database.Database, config: Config) {
  currentTask?.stop();
  currentTask = null;
  const plan = resolveSchedule(db, config);
  if (plan.action === "paused") {
    console.log(`[pipeline] scheduled runs paused (${plan.reason})`);
    return null;
  }
  if (plan.action === "invalid") {
    console.error(`[pipeline] invalid cron expression: ${plan.expression}`);
    return null;
  }
  currentTask = cron.schedule(
    plan.expression,
    async () => {
      console.log("[pipeline] scheduled run started");
      const outcome = await runScheduledForAllUsers(db, config);
      console.log(
        `[pipeline] scheduled run finished: ${outcome.completed} completed, ${outcome.skipped} skipped (already running, or paused by the user's Sources settings), ${outcome.failed} failed`,
      );
    },
    { timezone: plan.timezone },
  );
  console.log(
    `[pipeline] scheduler started: ${plan.expression} (${plan.timezone})`,
  );
  return currentTask;
}

export function rescheduleCron(db: Database.Database, config: Config) {
  return startCron(db, config);
}
