// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { clientIpFrom, LoginLimiter } from "../src/lib/loginLimiter.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};

const json = (cookie: string, body: unknown, method = "POST") => ({
  method,
  headers: { cookie, "content-type": "application/json" },
  body: JSON.stringify(body),
});

async function signup(app: ReturnType<typeof createApp>, email: string) {
  const res = await app.request("/api/auth/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "password123" }),
  });
  expect(res.status).toBe(201);
  return res.headers.get("set-cookie")!.split(";")[0];
}

function addJob(db: Database.Database, id: string, userId: string) {
  db.prepare(
    "INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,description_snippet,job_url,date_scraped,pipeline_status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
  ).run(id, userId, id, "Ops Manager", "Example", "Sydney", "", "https://example.test", "now", "inbox", "now");
}

describe("API hardening (G15)", () => {
  let db: Database.Database, app: ReturnType<typeof createApp>, owner: string, other: string;
  let ownerId: string, otherId: string;
  beforeEach(async () => {
    db = openDatabase(":memory:");
    app = createApp({ db, config, agentToken: "agent-secret" });
    owner = await signup(app, "owner@example.com");
    other = await signup(app, "other@example.com");
    const id = (email: string) => (db.prepare("SELECT id FROM users WHERE email=?").get(email) as any).id;
    ownerId = id("owner@example.com");
    otherId = id("other@example.com");
    addJob(db, "job-owner", ownerId);
    addJob(db, "job-other", otherId);
  });

  it("ignores request-body keys that are not real columns", async () => {
    const prefs = await (await app.request("/api/preferences", { headers: { cookie: other } })).json();
    const res = await app.request(
      "/api/preferences",
      json(other, { ...prefs, "salary_min=(SELECT 1)--": 1, not_a_column: "x" }, "PUT"),
    );
    expect(res.status).toBe(200);
    const resume = await app.request(
      "/api/resume",
      json(other, { raw_text: "Ops lead", "x) VALUES(1)--": 1, user_id: ownerId }),
    );
    expect(resume.status).toBe(200);
    expect((db.prepare("SELECT user_id FROM resume_profile").get() as any).user_id).toBe(otherId);
  });

  it("will not let a user write a match into another account", async () => {
    const res = await app.request(
      "/api/jobs/job-other/match",
      json(owner, { user_id: otherId, match_score: 99, recommendation: "x" }),
    );
    expect(res.status).toBe(404);
    const own = await app.request(
      "/api/jobs/job-owner/match",
      json(owner, { user_id: otherId, match_score: 99, recommendation: "x" }),
    );
    expect(own.status).toBe(200);
    expect((db.prepare("SELECT user_id FROM job_matches WHERE job_id='job-owner'").get() as any).user_id).toBe(ownerId);
    expect((await app.request("/api/jobs/job-other/artifacts", json(owner, { artifact_type: "x", content: {}, agent: "a", version: "1" }))).status).toBe(404);
  });

  it("rejects unknown pipeline statuses", async () => {
    expect((await app.request("/api/jobs/job-owner/status", json(owner, { status: "hacked" }))).status).toBe(400);
    expect((await app.request("/api/jobs/status-bulk", json(owner, { jobIds: ["job-owner"], status: "nope" }))).status).toBe(400);
    expect((await app.request("/api/jobs/job-owner/status", json(owner, { status: "applied" }))).status).toBe(200);
  });

  it("reads package approval from the database, not the browser", async () => {
    const gen = await app.request(
      "/api/documents/generate",
      json(owner, { job_id: "job-owner", document_type: "resume", content: { sections: [] } }),
    );
    const { revision } = await gen.json();
    const forged = await app.request(
      "/api/documents/package",
      json(owner, { jobId: "job-owner", resumeRevision: { ...revision, approval_status: "approved" } }),
    );
    expect(forged.status).toBe(400);
    await app.request(`/api/documents/${revision.id}/approve`, json(owner, {}));
    const ok = await app.request("/api/documents/package", json(owner, { jobId: "job-owner", resumeRevision: { id: revision.id } }));
    expect(ok.status).toBe(200);
    expect((await app.request("/api/documents/package", json(other, { jobId: "job-owner" }))).status).toBe(404);
  });

  it("lets only the owner change the app-wide schedule, and validates it", async () => {
    expect((await app.request("/api/settings/schedule", json(other, { pipeline_cron: "0 7 * * *" }, "PUT"))).status).toBe(403);
    expect((await app.request("/api/settings/schedule", json(owner, { pipeline_cron: "not cron" }, "PUT"))).status).toBe(400);
    expect((await app.request("/api/settings/schedule", json(owner, { pipeline_timezone: "Mars/Base" }, "PUT"))).status).toBe(400);
    expect((await app.request("/api/settings/schedule", json(owner, { pipeline_cron: "0 7 * * *" }, "PUT"))).status).toBe(200);
  });

  it("sends security headers and rate-limits failed logins", async () => {
    const me = await app.request("/api/auth/me", { headers: { cookie: owner } });
    expect(me.headers.get("x-content-type-options")).toBe("nosniff");
    expect(me.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    const attempt = (password: string) =>
      app.request("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ email: "owner@example.com", password }),
      });
    for (let i = 0; i < 10; i++) expect((await attempt("wrong-password")).status).toBe(401);
    const blocked = await attempt("password123");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("checks the agent token on every agent route", async () => {
    for (const path of ["/api/agent/matches", "/api/agent/briefing/latest", "/api/agent/run/status", "/api/agent/preferences", "/api/agent/runs/latest/trace"])
      expect((await app.request(path, { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    // Two accounts and no AGENT_USER_ID: the token is bound to the first signup, so it resolves.
    expect((await app.request("/api/agent/preferences", { headers: { "x-agent-token": "agent-secret" } })).status).toBe(200);
  });
});

describe("LoginLimiter", () => {
  it("unblocks after the window and clears on success", () => {
    let t = 0;
    const limiter = new LoginLimiter(2, 1000, () => t);
    limiter.fail(["k"]);
    limiter.fail(["k"]);
    expect(limiter.retryAfter(["k"])).toBe(1);
    t = 1001;
    expect(limiter.retryAfter(["k"])).toBe(0);
    limiter.fail(["k"]);
    limiter.succeed(["k"]);
    expect(limiter.retryAfter(["k"])).toBe(0);
  });
});

describe("login limiter hardening", () => {
  it("caps how many keys it remembers, dropping the least recently failed", () => {
    let t = 0;
    const limiter = new LoginLimiter(2, 60_000, () => t, 3);
    for (const key of ["a", "b", "c"]) limiter.fail([key]);
    t = 1;
    limiter.fail(["a"]); // a is now the most recent
    limiter.fail(["d"]); // over the cap: b (least recent) is dropped
    expect(limiter.size).toBe(3);
    expect(limiter.retryAfter(["a"])).toBeGreaterThan(0);
    limiter.fail(["b"]);
    limiter.fail(["b"]);
    expect(limiter.retryAfter(["b"])).toBeGreaterThan(0);
    expect(limiter.size).toBe(3);
  });

  it("uses the last, proxy-added x-forwarded-for entry", () => {
    expect(clientIpFrom("198.51.100.1, 203.0.113.9")).toBe("203.0.113.9");
    expect(clientIpFrom(" 203.0.113.9 ")).toBe("203.0.113.9");
    expect(clientIpFrom("")).toBe("local");
    expect(clientIpFrom(undefined)).toBe("local");
  });
});

describe("saved search edit and delete (G17)", () => {
  it("updates only your own search, validates fields, and deletes it", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const owner = await signup(app, "owner@example.com");
    const other = await signup(app, "other@example.com");
    const created = await (await app.request("/api/search-profiles", json(owner, { name: "CRM", target_titles: ["CRM Manager"], locations: ["Sydney"], salary_min: 140000 }))).json();
    expect((await app.request(`/api/search-profiles/${created.id}`, json(other, { name: "Hijack" }, "PATCH"))).status).toBe(404);
    expect((await app.request(`/api/search-profiles/${created.id}`, json(owner, { target_titles: [" "] }, "PATCH"))).status).toBe(400);
    expect((await app.request(`/api/search-profiles/${created.id}`, json(owner, { salary_min: -5 }, "PATCH"))).status).toBe(400);
    const updated = await app.request(`/api/search-profiles/${created.id}`, json(owner, { name: "CRM heads", target_titles: ["Head of CRM", "Head of CRM", "CRM Lead"], locations: ["Remote"], salary_min: null }, "PATCH"));
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ name: "CRM heads", target_titles: ["Head of CRM", "CRM Lead"], locations: ["Remote"], salary_min: null, active: true });
    expect((await app.request(`/api/search-profiles/${created.id}`, { method: "DELETE", headers: { cookie: other } })).status).toBe(404);
    expect((await app.request(`/api/search-profiles/${created.id}`, { method: "DELETE", headers: { cookie: owner } })).status).toBe(200);
    expect(db.prepare("SELECT count(*) c FROM search_profiles WHERE id=?").get(created.id)).toEqual({ c: 0 });
  });
});
