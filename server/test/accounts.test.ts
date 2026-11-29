// @vitest-environment node
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { deterministicFilter, wantsFullTimeOnly, wantsPermanentOnly } from "../src/lib/dealbreakers.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
async function signup(app: ReturnType<typeof createApp>, email: string) {
  const res = await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) });
  return res.headers.get("set-cookie")!.split(";")[0];
}

describe("new accounts get their own profile (G11)", () => {
  it("seeds the owner defaults for the first account only", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const owner = await signup(app, "owner@example.com");
    const tester = await signup(app, "tester@example.com");
    const ownerPrefs = await (await app.request("/api/preferences", { headers: { cookie: owner } })).json();
    expect(ownerPrefs).toMatchObject({ salary_min: 140000, work_types: ["Full time"] });
    expect(ownerPrefs.target_titles).toContain("CRM Manager");
    expect(await (await app.request("/api/search-profiles", { headers: { cookie: owner } })).json()).toHaveLength(3);

    const testerPrefs = await (await app.request("/api/preferences", { headers: { cookie: tester } })).json();
    expect(testerPrefs).toMatchObject({ salary_min: null, salary_target: null, target_titles: [], locations: [], work_types: [], job_goals: null });
    expect(await (await app.request("/api/search-profiles", { headers: { cookie: tester } })).json()).toEqual([]);
  });

  it("reports setup status so the briefing can show what is missing", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    await signup(app, "owner@example.com");
    const tester = await signup(app, "tester@example.com");
    const status = await (await app.request("/api/setup-status", { headers: { cookie: tester } })).json();
    expect(status).toEqual({
      has_resume: false, active_searches: 0, has_target_titles: false, has_salary_floor: false,
      ai_configured: false, scraper_configured: false, schedule: { paused: true, expression: null, timezone: null },
    });
  });
});

describe("work-type preferences drive the contract filter", () => {
  const contract = { title: "Ops Manager", company: "X", work_type: "Contract/Temp", salary_range: "" };
  it("drops contracts by default: full-time-only, no preference stored, or an empty list", () => {
    expect(deterministicFilter(contract, { work_types: ["Full time"] }).reason).toBe("contract");
    expect(deterministicFilter(contract, {}).reason).toBe("contract");
    expect(deterministicFilter(contract, { work_types: [] }).reason).toBe("contract");
    expect(deterministicFilter(contract, { work_types: ["Full time", "Part time"] }).reason).toBe("contract");
    expect(wantsPermanentOnly({ work_types: [] })).toBe(true);
    expect(wantsPermanentOnly({ work_types: "[]" })).toBe(true);
  });
  it("keeps contracts only when the user explicitly selected a contract, temp, or casual work type", () => {
    expect(deterministicFilter(contract, { work_types: ["Full time", "Contract/Temp"] }).reason).toBeNull();
    expect(deterministicFilter(contract, { work_types: ["Contract"] }).reason).toBeNull();
    expect(deterministicFilter(contract, { work_types: ["Casual"] }).reason).toBeNull();
    expect(wantsPermanentOnly({ work_types: ["Contract"] })).toBe(false);
  });
  it("only uses SEEK's full-time filter when every chosen type is full time", () => {
    expect(wantsFullTimeOnly({ work_types: ["Full time"] })).toBe(true);
    expect(wantsFullTimeOnly({ work_types: [] })).toBe(false);
    expect(wantsFullTimeOnly({ work_types: ["Full time", "Part time"] })).toBe(false);
  });
});
