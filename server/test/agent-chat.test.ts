// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { describeAction, parseCommand, validateAction } from "../src/lib/agentActions.js";
import { sanitizeMessages } from "../src/lib/agentChat.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
afterEach(() => vi.unstubAllGlobals());
const post = (cookie: string, path: string, body: unknown) => ({ method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });

async function setup(cfg: Config = config) {
  const db = openDatabase(":memory:");
  const app = createApp({ db, config: cfg, agentToken: "agent-secret" });
  const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
  const owner = await signup("owner@example.com");
  const other = await signup("other@example.com");
  return { db, app, owner, other };
}

describe("action whitelist (G23)", () => {
  it("accepts only known actions and normalises their values", () => {
    expect(validateAction({ type: "set_salary_floor", amount: 150 })).toEqual({ type: "set_salary_floor", amount: 150000 });
    expect(validateAction({ type: "set_freshness", days: 10 })).toEqual({ type: "set_freshness", days: 7 });
    expect(validateAction({ type: "set_work_modes", modes: ["remote", "onsite", "space"] })).toEqual({ type: "set_work_modes", modes: ["Remote", "On-site"] });
    expect(validateAction({ type: "set_theme", theme: "Sunset Editorial" })).toEqual({ type: "set_theme", theme: "sunset-editorial" });
    expect(validateAction({ type: "pause_source", source: "linkedin" })).toBeNull();
    expect(validateAction({ type: "apply_to_job", job: "x" })).toBeNull();
    expect(validateAction({ type: "set_salary_floor", amount: -1 })).toBeNull();
    expect(validateAction(null)).toBeNull();
  });
  it("describes each action in plain words", () => {
    expect(describeAction({ type: "set_salary_floor", amount: 150000 })).toBe("Set your salary floor to $150k (also used by your next search)");
    expect(describeAction({ type: "set_freshness", days: 1 })).toBe("Only show roles posted in the last 24 hours");
  });
  it("understands common requests without AI", () => {
    expect(parseCommand("Raise my salary floor to $150k")).toEqual([{ type: "set_salary_floor", amount: 150000 }]);
    expect(parseCommand("only show roles from the last 7 days")).toEqual([{ type: "set_freshness", days: 7 }]);
    expect(parseCommand("remote only please")).toEqual([{ type: "set_work_modes", modes: ["Remote"] }]);
    expect(parseCommand("Pause SEEK for a while")).toEqual([{ type: "pause_source", source: "seek" }]);
    expect(parseCommand('add "Head of Customer" as a target title')).toEqual([{ type: "add_target_title", title: "Head of Customer" }]);
    expect(parseCommand("how is my search going?")).toEqual([]);
  });
  it("cleans the conversation", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }));
    expect(sanitizeMessages(many)).toHaveLength(12);
    expect(sanitizeMessages([{ role: "system", content: "x".repeat(3000) }, { role: "user", content: "  " }, "junk"])).toEqual([{ role: "user", content: "x".repeat(2000) }]);
  });
});

describe("POST /api/agent-chat", () => {
  it("works in command mode without an AI key", async () => {
    const { app, owner } = await setup();
    const r = await (await app.request("/api/agent-chat", post(owner, "", { messages: [{ role: "user", content: "raise my floor to $160k and only last 3 days" }] }))).json();
    expect(r.mode).toBe("commands");
    expect(r.actions.map((a: { description: string }) => a.description)).toEqual(["Set your salary floor to $160k (also used by your next search)", "Only show roles posted in the last 3 days"]);
    const q = await (await app.request("/api/agent-chat", post(owner, "", { messages: [{ role: "user", content: "what should I do today?" }] }))).json();
    expect(q.reply).toMatch(/XAI_API_KEY is missing/);
    expect((await app.request("/api/agent-chat", { method: "POST", body: "{}" })).status).toBe(401);
  });

  it("uses the AI's reply but drops actions outside the whitelist", async () => {
    const { app, owner } = await setup({ ...config, xaiApiKey: "test" });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: "Your top pick is strong. Want a higher floor?", actions: [{ type: "set_salary_floor", amount: 155000 }, { type: "apply_to_job", job: "j1" }] }) } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await (await app.request("/api/agent-chat", post(owner, "", { messages: [{ role: "user", content: "help" }], context: "Home" }))).json();
    expect(r).toMatchObject({ mode: "ai", model: "grok-4.3", reply: "Your top pick is strong. Want a higher floor?" });
    expect(r.actions).toEqual([{ action: { type: "set_salary_floor", amount: 155000 }, description: expect.stringContaining("$155k") }]);
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    const prompt = JSON.stringify(sent);
    expect(prompt).toContain("Never claim to apply for jobs");
    expect(prompt).toContain("opened the chat from: Home");
    expect(prompt).toContain("Tone: warm");
  });

  it("falls back to commands when the AI errors", async () => {
    const { app, owner } = await setup({ ...config, xaiApiKey: "test" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    const r = await (await app.request("/api/agent-chat", post(owner, "", { messages: [{ role: "user", content: "pause seek" }] }))).json();
    expect(r.mode).toBe("commands");
    expect(r.actions[0].action).toEqual({ type: "pause_source", source: "seek" });
  });
});

describe("POST /api/agent-chat/apply", () => {
  it("applies confirmed changes to the right user only", async () => {
    const { db, app, owner, other } = await setup();
    const apply = (cookie: string, action: unknown) => app.request("/api/agent-chat/apply", post(cookie, "", { action }));
    expect((await apply(owner, { type: "apply_to_job" })).status).toBe(400);
    expect(await (await apply(owner, { type: "set_salary_floor", amount: 155000 })).json()).toMatchObject({ ok: true });
    await apply(owner, { type: "set_freshness", days: 7 });
    await apply(owner, { type: "add_target_title", title: "Head of Customer" });
    await apply(owner, { type: "pause_source", source: "seek" });
    const theme = await (await apply(owner, { type: "set_theme", theme: "crisp-mono" })).json();
    expect(theme.settings).toMatchObject({ theme: "crisp-mono" });
    expect((await apply(owner, { type: "pause_saved_search", name: "Nope" })).status).toBe(400);
    expect((await apply(owner, { type: "pause_saved_search", name: "crm manager" })).status).toBe(200);

    const prefs = await (await app.request("/api/preferences", { headers: { cookie: owner } })).json();
    expect(prefs.salary_min).toBe(155000);
    expect(prefs.target_titles).toContain("Head of Customer");
    expect((await (await app.request("/api/user-settings", { headers: { cookie: owner } })).json()).radar).toMatchObject({ freshnessDays: 7 });
    const sources = await (await app.request("/api/sources", { headers: { cookie: owner } })).json();
    expect(sources[0].enabled).toBe(false);
    const ownerId = (db.prepare("SELECT id FROM users WHERE email='owner@example.com'").get() as { id: string }).id;
    expect(db.prepare("SELECT active FROM search_profiles WHERE user_id=? AND name='CRM Manager'").get(ownerId)).toEqual({ active: 0 });

    const otherPrefs = await (await app.request("/api/preferences", { headers: { cookie: other } })).json();
    expect(otherPrefs.salary_min).toBeNull();
  });
});

describe("GET /api/agent-hub", () => {
  it("lists the built-in and external agents, and records when your agent last used the API", async () => {
    const { app, owner } = await setup();
    const hub = await (await app.request("/api/agent-hub", { headers: { cookie: owner } })).json();
    expect(hub.agents[0]).toMatchObject({ id: "builtin", can_chat: true, configured: false, missing: "XAI_API_KEY" });
    expect(hub.agents[1]).toMatchObject({ id: "external", can_chat: false, bound_to_you: true, last_used_at: null });
    expect(JSON.stringify(hub)).not.toContain("agent-secret");
    await app.request("/api/agent/preferences", { headers: { authorization: "Bearer agent-secret" } });
    const after = await (await app.request("/api/agent-hub", { headers: { cookie: owner } })).json();
    expect(after.agents[1].last_used_at).toEqual(expect.any(String));
  });
});
