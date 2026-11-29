// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { runScheduledForAllUsers } from "../src/cron.js";
import { setScrapeSeekForTests } from "../src/lib/pipeline.js";
import { adapterFor } from "../src/lib/sources/registry.js";
import { NOT_ACTIVE_MESSAGE } from "../src/lib/sources/generic.js";
import { shouldRunScheduled } from "../src/lib/sources/store.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
const send = (cookie: string, body: unknown, method = "POST") => ({ method, headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => setScrapeSeekForTests());

async function setup() {
  const db = openDatabase(":memory:");
  const app = createApp({ db, config, agentToken: "agent-secret" });
  const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
  const owner = await signup("owner@example.com");
  const other = await signup("other@example.com");
  const userId = (db.prepare("SELECT id FROM users WHERE email='owner@example.com'").get() as { id: string }).id;
  return { db, app, owner, other, userId };
}
const seekRow = async (app: Awaited<ReturnType<typeof setup>>["app"], cookie: string) =>
  ((await (await app.request("/api/sources", { headers: { cookie } })).json()) as Array<{ id: string; source_key: string }>).find((s) => s.source_key === "seek")!;

describe("source adapters (G21)", () => {
  it("routes SEEK to the real scraper and unknown sites to a not-active stub", async () => {
    expect(adapterFor({ source_key: "seek", name: "SEEK" })).toMatchObject({ key: "seek", supported: true });
    const stub = adapterFor({ source_key: "custom:au.indeed.com", name: "Indeed" });
    expect(stub).toMatchObject({ kind: "custom", supported: false });
    expect(await stub.search(config, { keywords: "x", locations: [] })).toEqual({ jobs: [], diagnostics: { message: NOT_ACTIVE_MESSAGE } });
  });
});

describe("sources API", () => {
  it("gives every account SEEK, and saves custom sites as not active", async () => {
    const { app, owner, other } = await setup();
    const list = await (await app.request("/api/sources", { headers: { cookie: owner } })).json();
    expect(list).toEqual([expect.objectContaining({ source_key: "seek", name: "SEEK", kind: "builtin", enabled: true, frequency: "daily", supported: true, jobs_collected: 0 })]);

    const added = await app.request("/api/sources", send(owner, { name: "Indeed", url: "https://au.indeed.com/" }));
    expect(added.status).toBe(201);
    expect(await added.json()).toMatchObject({ source_key: "custom:au.indeed.com", kind: "custom", enabled: false, status: "not_active", supported: false });
    expect((await app.request("/api/sources", send(owner, { name: "Indeed", url: "https://au.indeed.com" }))).status).toBe(409);
    expect((await app.request("/api/sources", send(owner, { name: "Bad", url: "not a url" }))).status).toBe(400);
    expect((await app.request("/api/sources", send(owner, { name: "Bad", url: "javascript:alert(1)" }))).status).toBe(400);
    expect((await app.request("/api/sources", send(owner, { name: "SEEK again", url: "https://www.seek.com.au/jobs" }))).status).toBe(400);
    expect((await app.request("/api/sources", send(owner, { name: "", url: "https://x.com" }))).status).toBe(400);

    // Scoped per user
    expect(await (await app.request("/api/sources", { headers: { cookie: other } })).json()).toHaveLength(1);
  });

  it("changes SEEK's switch and frequency, validates, and won't delete built-ins", async () => {
    const { app, owner, other } = await setup();
    const seek = await seekRow(app, owner);
    expect(await (await app.request(`/api/sources/${seek.id}`, send(owner, { enabled: false, frequency: "weekly" }, "PATCH"))).json()).toMatchObject({ enabled: false, frequency: "weekly" });
    expect((await app.request(`/api/sources/${seek.id}`, send(owner, { frequency: "hourly" }, "PATCH"))).status).toBe(400);
    expect((await app.request(`/api/sources/${seek.id}`, send(other, { enabled: true }, "PATCH"))).status).toBe(404);
    expect((await app.request(`/api/sources/${seek.id}`, { method: "DELETE", headers: { cookie: owner } })).status).toBe(400);
    const site = await (await app.request("/api/sources", send(owner, { name: "Jora", url: "https://au.jora.com" }))).json();
    expect((await app.request(`/api/sources/${site.id}`, { method: "DELETE", headers: { cookie: other } })).status).toBe(404);
    expect((await app.request(`/api/sources/${site.id}`, { method: "DELETE", headers: { cookie: owner } })).status).toBe(200);
  });
});

describe("sources drive the pipeline, scheduler, and feed", () => {
  const addJob = (db: Database.Database, userId: string, id: string) =>
    db.prepare("INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,description_snippet,job_url,date_scraped,pipeline_status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .run(id, userId, id, "Ops Lead", "Acme", "Sydney", "", "", new Date().toISOString(), "inbox", new Date().toISOString());

  it("skips searching when SEEK is off and says why", async () => {
    const { app, owner } = await setup();
    const scrape = vi.fn(async () => ({ jobs: [], diagnostics: {} }));
    setScrapeSeekForTests(scrape as never);
    const seek = await seekRow(app, owner);
    await app.request(`/api/sources/${seek.id}`, send(owner, { enabled: false }, "PATCH"));
    const run = await (await app.request("/api/pipeline/run", send(owner, {}))).json();
    expect(scrape).not.toHaveBeenCalled();
    expect(run.reasons).toContain("SEEK is turned off in Sources");
  });

  it("hides paused-source jobs from Home and counts them", async () => {
    const { db, app, owner, userId } = await setup();
    addJob(db, userId, "j1");
    expect((await (await app.request("/api/home", { headers: { cookie: owner } })).json()).matches).toHaveLength(1);
    const seek = await seekRow(app, owner);
    await app.request(`/api/sources/${seek.id}`, send(owner, { enabled: false }, "PATCH"));
    const home = await (await app.request("/api/home", { headers: { cookie: owner } })).json();
    expect(home.matches).toHaveLength(0);
    expect(home.paused_source_jobs).toBe(1);
  });

  it("follows each user's frequency in scheduled runs", async () => {
    const { db, app, owner, userId } = await setup();
    const seek = await seekRow(app, owner);
    expect(shouldRunScheduled(db, userId)).toEqual({ run: true });
    await app.request(`/api/sources/${seek.id}`, send(owner, { frequency: "manual" }, "PATCH"));
    expect(shouldRunScheduled(db, userId)).toMatchObject({ run: false });
    await app.request(`/api/sources/${seek.id}`, send(owner, { frequency: "weekly" }, "PATCH"));
    db.prepare("INSERT INTO run_traces(id,user_id,started_at,status,created_at) VALUES('t',?,?,'completed',?)").run(userId, new Date(Date.now() - 2 * 86400000).toISOString(), new Date().toISOString());
    expect(shouldRunScheduled(db, userId)).toMatchObject({ run: false, reason: "weekly search already ran this week" });
    expect(shouldRunScheduled(db, userId, new Date(Date.now() + 6 * 86400000))).toEqual({ run: true });

    const ran: string[] = [];
    const outcome = await runScheduledForAllUsers(db, config, (async (_d: unknown, _c: unknown, id: string) => { ran.push(id); return {}; }) as never);
    expect(ran).not.toContain(userId);
    expect(outcome.skipped).toBe(1);
    expect(outcome.completed).toBe(1);
  });
});
