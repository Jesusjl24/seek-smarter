// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { addDays, humanDate, isIsoDate, localDate } from "../src/lib/applications.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
const send = (cookie: string, body: unknown, method = "POST") => ({ method, headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });

describe("application tracking (G7)", () => {
  let db: Database.Database, app: ReturnType<typeof createApp>, cookie: string, other: string, userId: string;
  const today = localDate("Australia/Sydney");
  beforeEach(async () => {
    db = openDatabase(":memory:");
    app = createApp({ db, config, agentToken: "agent-secret" });
    const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    cookie = await signup("owner@example.com");
    other = await signup("other@example.com");
    userId = (db.prepare("SELECT id FROM users WHERE email='owner@example.com'").get() as any).id;
    db.prepare("INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,description_snippet,job_url,date_scraped,pipeline_status,updated_at) VALUES('j1',?,'1','CRM Manager','Acme','Sydney','','https://x.test','now','shortlist','now')").run(userId);
  });
  const job = () => db.prepare("SELECT pipeline_status,applied_at,follow_up_at FROM jobs WHERE id='j1'").get() as any;
  const events = async () => (await app.request("/api/jobs/j1/events", { headers: { cookie } })).json();

  it("stamps the applied date and a follow-up in 7 days, and logs the change", async () => {
    await app.request("/api/jobs/j1/status", send(cookie, { status: "applied" }));
    expect(job()).toEqual({ pipeline_status: "applied", applied_at: today, follow_up_at: addDays(today, 7) });
    expect((await events())[0]).toMatchObject({ event_type: "status_change", note: "Shortlist → Applied" });
    // Moving further keeps the original applied date and follow-up.
    await app.request("/api/jobs/j1/status", send(cookie, { status: "interview" }));
    expect(job()).toMatchObject({ applied_at: today, follow_up_at: addDays(today, 7) });
    // Closing clears the follow-up but keeps history.
    await app.request("/api/jobs/status-bulk", send(cookie, { jobIds: ["j1"], status: "rejected" }));
    expect(job()).toMatchObject({ pipeline_status: "rejected", follow_up_at: null, applied_at: today });
    expect((await events()).map((e: any) => e.note)).toEqual(["Interview → Rejected", "Applied → Interview", "Shortlist → Applied"]);
  });

  it("counts follow-ups that are due and lets the user mark one done", async () => {
    await app.request("/api/jobs/j1/status", send(cookie, { status: "applied" }));
    expect((await (await app.request("/api/jobs/counts", { headers: { cookie } })).json()).follow_ups_due).toBe(0);
    await app.request("/api/jobs/j1/tracking", send(cookie, { follow_up_at: addDays(today, -1) }, "PATCH"));
    expect((await (await app.request("/api/jobs/counts", { headers: { cookie } })).json()).follow_ups_due).toBe(1);
    const agent = await (await app.request("/api/agent/briefing/latest", { headers: { authorization: "Bearer agent-secret" } })).json();
    expect(agent).toMatchObject({ briefing: null });
    const done = await app.request("/api/jobs/j1/follow-up-done", send(cookie, { note: "Emailed the recruiter" }));
    expect(await done.json()).toEqual({ ok: true, follow_up_at: addDays(today, 7) });
    expect((await events())[0]).toMatchObject({ event_type: "followed_up", note: `Emailed the recruiter. Next follow-up ${humanDate(addDays(today, 7))}` });
    expect((await (await app.request("/api/jobs/counts", { headers: { cookie } })).json()).follow_ups_due).toBe(0);
  });

  it("validates dates and notes, and keeps everything scoped to the owner", async () => {
    expect((await app.request("/api/jobs/j1/tracking", send(cookie, { applied_at: "2026-02-30" }, "PATCH"))).status).toBe(400);
    expect((await app.request("/api/jobs/j1/tracking", send(cookie, { applied_at: "2026-11-02" }, "PATCH"))).status).toBe(200);
    expect(job().applied_at).toBe("2026-11-02");
    expect((await app.request("/api/jobs/j1/events", send(cookie, { note: "  " }))).status).toBe(400);
    expect((await app.request("/api/jobs/j1/events", send(cookie, { note: "Spoke to hiring manager" }))).status).toBe(201);
    for (const req of [
      app.request("/api/jobs/j1/events", { headers: { cookie: other } }),
      app.request("/api/jobs/j1/events", send(other, { note: "x" })),
      app.request("/api/jobs/j1/tracking", send(other, { follow_up_at: null }, "PATCH")),
      app.request("/api/jobs/j1/follow-up-done", send(other, {})),
      app.request("/api/jobs/j1/status", send(other, { status: "applied" })),
    ]) expect((await req).status).toBe(404);
  });

  it("checks calendar dates strictly", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("29/02/2028")).toBe(false);
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(humanDate("2026-11-25")).toBe("25 Nov 2026");
  });
});

describe("briefing feedback feeds the tracker", () => {
  it("marking a briefing pick as applied starts tracking it", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const cookie = (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "o@example.com", password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    const userId = (db.prepare("SELECT id FROM users").get() as any).id;
    db.prepare("INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,description_snippet,job_url,date_scraped,pipeline_status,updated_at) VALUES('j9',?,'9','Ops Lead','Acme','Sydney','','https://x.test','now','inbox','now')").run(userId);
    expect((await app.request("/api/jobs/j9/feedback", send(cookie, { action: "applied" }))).status).toBe(200);
    const today = localDate("Australia/Sydney");
    expect(db.prepare("SELECT applied_at,follow_up_at FROM jobs WHERE id='j9'").get()).toEqual({ applied_at: today, follow_up_at: addDays(today, 7) });
  });
});
