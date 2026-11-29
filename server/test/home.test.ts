// @vitest-environment node
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { recordCheckIn, CHECK_IN_GAP_MS } from "../src/lib/home.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};

describe("check-ins (G20)", () => {
  it("keeps the same baseline on reloads and moves it on a new visit", () => {
    const db = openDatabase(":memory:");
    db.prepare("INSERT INTO users(id,email,password_hash,created_at) VALUES('u','u@example.com','h','now')").run();
    const t0 = new Date("2026-11-20T00:00:00Z");
    expect(recordCheckIn(db, "u", t0)).toBe("2026-11-13T00:00:00.000Z"); // first visit looks back a week
    const reload = new Date(t0.getTime() + 5 * 60 * 1000);
    expect(recordCheckIn(db, "u", reload)).toBe("2026-11-13T00:00:00.000Z");
    const nextDay = new Date(reload.getTime() + CHECK_IN_GAP_MS + 1000 + 86400000);
    expect(recordCheckIn(db, "u", nextDay)).toBe(reload.toISOString());
  });
});

describe("GET /api/home", () => {
  it("returns the pulse, preferences, and only this user's live matches", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    const cookie = await signup("owner@example.com");
    await signup("other@example.com");
    const id = (email: string) => (db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: string }).id;
    const owner = id("owner@example.com"), other = id("other@example.com");
    const recent = new Date().toISOString();
    const add = (jid: string, user: string, status: string) =>
      db.prepare("INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,description_snippet,job_url,date_scraped,pipeline_status,updated_at,date_posted) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(jid, user, jid, `Role ${jid}`, "Acme", "Sydney", "", "", recent, status, recent, "3d ago");
    add("j1", owner, "inbox"); add("j2", owner, "shortlist"); add("j3", owner, "not_fit"); add("j4", other, "inbox");
    db.prepare("INSERT INTO job_matches(id,user_id,job_id,match_score,recommendation,scored_at,grade,criteria_json) VALUES('m1',?,'j1',88,'Apply',?,'A',?)")
      .run(owner, recent, JSON.stringify({ role_fit: { score: 90 }, seniority: { score: 80 } }));

    const res = await app.request("/api/home", { headers: { cookie } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.matches.map((m: { id: string }) => m.id).sort()).toEqual(["j1", "j2"]);
    const j1 = body.matches.find((m: { id: string }) => m.id === "j1");
    expect(j1).toMatchObject({ grade: "A", match_score: 88, is_new: true, criteria: { role_fit: { score: 90 } } });
    expect(j1.criteria_json).toBeUndefined();
    expect(body.pulse).toMatchObject({ new_roles: 2, new_top_matches: 1, new_good_matches: 0, follow_ups_due: 0 });
    expect(body.preferences).toMatchObject({ salary_min: 140000, policy_strong: 80, policy_review: 75 });
    expect(body.has_resume).toBe(false);
    expect((await app.request("/api/home")).status).toBe(401);
  });
});
