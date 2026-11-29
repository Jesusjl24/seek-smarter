// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import type Database from "better-sqlite3";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { categoryOf, computeInsights, parseSalaryRange, scriptTakeaways } from "../src/lib/market.js";
import { aiTakeaways } from "../src/lib/insightsAgent.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
const now = new Date("2026-11-29T00:00:00Z");
const DAY = 86400000;
let n = 0;
function addJob(db: Database.Database, userId: string, title: string, salary: string | null, daysAgo: number, desc = "", company = "Acme") {
  n++;
  db.prepare("INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,salary_range,description_snippet,full_description,job_url,date_scraped,pipeline_status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(`j${n}`, userId, `s${n}`, title, company, "Sydney", salary, desc, desc, "", new Date(now.getTime() - daysAgo * DAY).toISOString(), "inbox", "now");
}
function seed() {
  const db = openDatabase(":memory:");
  db.prepare("INSERT INTO users(id,email,password_hash,created_at) VALUES('u','u@example.com','h','2026-01-01')").run();
  db.prepare("INSERT INTO candidate_preferences(user_id,target_titles,salary_min,salary_target,created_at,updated_at) VALUES('u',?,140000,165000,'now','now')").run(JSON.stringify(["CRM Manager", "Operations Manager"]));
  db.prepare("INSERT INTO resume_profile(id,user_id,raw_text,updated_at) VALUES('r','u','Led a Salesforce rollout and change management program','now')").run();
  addJob(db, "u", "Head of CRM", "$160k - $180k", 2, "Salesforce and Power BI reporting", "Harbour Bank");
  addJob(db, "u", "CRM Lead", "$150,000 - $170,000", 3, "Salesforce, Power BI", "Harbour Bank");
  addJob(db, "u", "Senior CRM Manager", "$140k - $150k", 5, "Power BI dashboards");
  addJob(db, "u", "Operations Manager", "$130k", 9, "change management");
  addJob(db, "u", "Operations Manager", "$40 per hour", 10, "");
  addJob(db, "u", "Data Analyst", null, 40, "");
  return db;
}
afterEach(() => vi.unstubAllGlobals());

describe("market maths (G22)", () => {
  it("parses annual salaries and ignores hourly rates", () => {
    expect(parseSalaryRange("$150,000 - $170,000")).toEqual({ low: 150000, high: 170000 });
    expect(parseSalaryRange("$40 per hour")).toBeNull();
    expect(parseSalaryRange("up to $200k + super")).toEqual({ low: 200000, high: 200000 });
  });
  it("buckets titles into the user's targets", () => {
    expect(categoryOf("Head of CRM", ["CRM Manager"])).toBe("CRM Manager");
    expect(categoryOf("Data Analyst", ["CRM Manager"])).toBe("other");
  });
  it("computes bands, demand, skill gaps, and repeat employers with sample sizes", () => {
    const i = computeInsights(seed(), "u", { now });
    expect(i.categories.map((c) => [c.key, c.count])).toEqual([["all", 6], ["CRM Manager", 3], ["Operations Manager", 2], ["other", 1]]);
    expect(i.sample).toEqual({ jobs: 6, with_salary: 4, days: 90 });
    expect(i.salary).toMatchObject({ n: 4, median: 152500, floor: 140000, ideal: [150000, 180000], enough: true, trend_pct: null });
    expect(i.demand).toMatchObject({ last7: 3, prev7: 2, change_pct: null });
    const skills = Object.fromEntries(i.skills.map((s) => [s.name, s]));
    expect(skills["Power BI"]).toMatchObject({ count: 3, share: 50, you_have: false });
    expect(skills["Salesforce"]).toMatchObject({ count: 2, you_have: true });
    expect(i.employers).toEqual([{ name: "Acme", count: 4 }, { name: "Harbour Bank", count: 2 }]);
  });
  it("narrows to one category", () => {
    const i = computeInsights(seed(), "u", { now, category: "CRM Manager" });
    expect(i.category).toBe("CRM Manager");
    expect(i.sample.jobs).toBe(3);
    expect(computeInsights(seed(), "u", { now, category: "bogus" }).category).toBe("all");
  });
  it("writes takeaways in the user's tone and flags the skill gap", () => {
    const i = computeInsights(seed(), "u", { now, category: "CRM Manager" });
    const warm = scriptTakeaways(i, "warm", "CRM roles");
    const direct = scriptTakeaways(i, "direct", "CRM roles");
    expect(warm.find((t) => t.kind === "skills")!.title).toBe("Power BI keeps coming up");
    expect(direct.find((t) => t.kind === "skills")!.title).toBe("Gap: Power BI (100% of ads)");
    expect(direct.find((t) => t.kind === "salary")!.title).toMatch(/^Median \$\d+k$/);
    expect(new Set(warm.map((t) => t.key)).size).toBe(warm.length);
  });
  it("says nothing about salary with too few samples", () => {
    const db = openDatabase(":memory:");
    db.prepare("INSERT INTO users(id,email,password_hash,created_at) VALUES('u','u@example.com','h','now')").run();
    addJob(db, "u", "CRM Lead", "$150k", 1);
    const i = computeInsights(db, "u", { now });
    expect(i.salary.enough).toBe(false);
    expect(i.takeaways.find((t) => t.kind === "salary")).toBeUndefined();
  });
});

describe("AI takeaways", () => {
  it("uses scripted takeaways without an AI key, and validates AI output", async () => {
    const insights = computeInsights(seed(), "u", { now });
    expect((await aiTakeaways(config, insights, "warm")).source).toBe("script");
    const withKey = { ...config, xaiApiKey: "test-key" };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ takeaways: [{ kind: "salary", title: "Pay is strong", body: "Median above floor." }, { kind: "weird", title: "x", body: "y" }] }) } }] }), { status: 200 })));
    const ai = await aiTakeaways(withKey, insights, "direct");
    expect(ai.source).toBe("ai");
    expect(ai.takeaways).toEqual([expect.objectContaining({ kind: "salary", title: "Pay is strong" })]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    expect((await aiTakeaways(withKey, insights, "direct")).source).toBe("script");
  });
});

describe("insights API and bookmarks", () => {
  it("serves insights and keeps bookmarks per user", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    const a = await signup("a@example.com"), b = await signup("b@example.com");
    expect((await app.request("/api/insights")).status).toBe(401);
    expect(await (await app.request("/api/insights", { headers: { cookie: a } })).json()).toMatchObject({ category: "all", sample: { jobs: 0 } });
    const post = (cookie: string, body: unknown) => app.request("/api/insights/bookmarks", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
    expect((await post(a, { title: "", body: "x" })).status).toBe(400);
    const saved = await (await post(a, { key: "0123456789abcdef", title: "Pay is strong", body: "Median above floor.", kind: "salary", category: "all" })).json();
    expect(saved).toHaveLength(1);
    await post(a, { key: "0123456789abcdef", title: "Pay is strong", body: "Median above floor." });
    expect(await (await app.request("/api/insights/bookmarks", { headers: { cookie: a } })).json()).toHaveLength(1);
    expect(await (await app.request("/api/insights/bookmarks", { headers: { cookie: b } })).json()).toHaveLength(0);
    expect((await app.request("/api/insights/bookmarks/0123456789abcdef", { method: "DELETE", headers: { cookie: b } })).status).toBe(404);
    expect((await app.request("/api/insights/bookmarks/0123456789abcdef", { method: "DELETE", headers: { cookie: a } })).status).toBe(200);
    expect((await app.request("/api/insights/takeaways", { method: "POST", headers: { cookie: a, "content-type": "application/json" }, body: "{}" })).status).toBe(200);
  });
});
