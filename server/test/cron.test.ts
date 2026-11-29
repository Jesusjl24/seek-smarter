// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "../src/db.js";
import { resolveSchedule, runScheduledForAllUsers, startCron } from "../src/cron.js";
import { configureAgentRun, resetAgentRunState, runExclusive, RunInProgressError } from "../src/lib/agentRun.js";
import type { Config } from "../src/config.js";

const base: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "0 6 * * *", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
const setCron = (db: any, value: string) =>
  db.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES('pipeline_cron',?,'now') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(value);
const addUser = (db: any, id: string, at: string) => db.prepare("INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,?,?)").run(id, `${id}@example.com`, "hash", at);

afterEach(() => { resetAgentRunState(); vi.restoreAllMocks(); });

describe("scheduler (G12)", () => {
  it("stays paused when PIPELINE_CRON=off even if settings hold a schedule", () => {
    const db = openDatabase(":memory:");
    setCron(db, "0 7 * * *");
    expect(resolveSchedule(db, { ...base, pipelineCron: "off" })).toMatchObject({ action: "paused" });
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(startCron(db, { ...base, pipelineCron: "OFF" })).toBeNull();
  });

  it("pauses when settings say off while env is a valid expression", () => {
    const db = openDatabase(":memory:");
    setCron(db, "off");
    expect(resolveSchedule(db, base)).toEqual({ action: "paused", reason: "schedule set to off in settings" });
  });

  it("refuses an invalid expression", () => {
    const db = openDatabase(":memory:");
    setCron(db, "every morning");
    expect(resolveSchedule(db, base)).toEqual({ action: "invalid", expression: "every morning" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(startCron(db, base)).toBeNull();
  });

  it("starts a task for a valid schedule without running the pipeline", () => {
    const db = openDatabase(":memory:");
    setCron(db, "15 6 * * 1-5");
    expect(resolveSchedule(db, base)).toEqual({ action: "schedule", expression: "15 6 * * 1-5", timezone: "Australia/Sydney" });
    const runner = vi.fn();
    configureAgentRun({ runner });
    vi.spyOn(console, "log").mockImplementation(() => {});
    const task = startCron(db, base);
    expect(task).not.toBeNull();
    task!.stop();
    expect(runner).not.toHaveBeenCalled();
  });
});

describe("scheduled run isolation (G16)", () => {
  it("keeps going for other users when one user's run fails", async () => {
    const db = openDatabase(":memory:");
    addUser(db, "a", "2026-01-01");
    addUser(db, "b", "2026-01-02");
    addUser(db, "c", "2026-01-03");
    const ran: string[] = [];
    const run = vi.fn(async (_db: any, _cfg: any, userId: string) => {
      ran.push(userId);
      if (userId === "a") throw new Error("Firecrawl 500");
      return {};
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const outcome = await runScheduledForAllUsers(db, base, run as any);
    expect(ran).toEqual(["a", "b", "c"]);
    expect(outcome).toEqual({ completed: 2, skipped: 0, failed: 1 });
  });

  it("skips a user whose manual run is still going instead of overlapping", async () => {
    const db = openDatabase(":memory:");
    addUser(db, "a", "2026-01-01");
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const runner = vi.fn(async () => { await gate; return {}; });
    configureAgentRun({ runner: runner as any });
    const manual = runExclusive(db, base, "a");
    await expect(runExclusive(db, base, "a")).rejects.toBeInstanceOf(RunInProgressError);
    const outcome = await runScheduledForAllUsers(db, base);
    expect(outcome).toEqual({ completed: 0, skipped: 1, failed: 0 });
    release();
    await manual;
    expect(runner).toHaveBeenCalledTimes(1);
  });
});
