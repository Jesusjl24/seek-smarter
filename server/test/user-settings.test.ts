// @vitest-environment node
import { describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { getUserSettings, toneInstruction } from "../src/lib/userSettings.js";
import type { Config } from "../src/config.js";

const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: "/tmp/seek-smarter-test",
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
const put = (cookie: string, body: unknown) => ({ method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });

describe("user settings API (G19)", () => {
  it("returns defaults, saves partial updates, validates, and scopes per user", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    const a = await signup("a@example.com"), b = await signup("b@example.com");
    expect((await app.request("/api/user-settings")).status).toBe(401);
    expect(await (await app.request("/api/user-settings", { headers: { cookie: a } })).json()).toEqual({ theme: "midnight-studio", density: "airy", tone: "warm", radar: {}, updated_at: null });

    const saved = await app.request("/api/user-settings", put(a, { theme: "sunset-editorial", density: "compact", ignored: 1 }));
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ theme: "sunset-editorial", density: "compact", tone: "warm" });
    expect(await (await app.request("/api/user-settings", put(a, { tone: "direct" }))).json()).toMatchObject({ theme: "sunset-editorial", tone: "direct" });

    for (const bad of [{ theme: "neon" }, { density: "tiny" }, { tone: "rude" }, { radar: [1] }])
      expect((await app.request("/api/user-settings", put(a, bad))).status).toBe(400);
    expect((await app.request("/api/user-settings", { method: "PUT", headers: { cookie: a, "content-type": "application/json" }, body: "nope" })).status).toBe(400);

    expect(await (await app.request("/api/user-settings", { headers: { cookie: b } })).json()).toMatchObject({ theme: "midnight-studio", updated_at: null });
  });

  it("gives the AI a tone line for each setting", () => {
    expect(toneInstruction("warm")).toMatch(/warm and encouraging/);
    expect(toneInstruction("direct")).toMatch(/direct and concise/);
  });

  it("falls back to defaults for a corrupted row", () => {
    const db = openDatabase(":memory:");
    db.prepare("INSERT INTO users(id,email,password_hash,created_at) VALUES('u','u@example.com','h','now')").run();
    db.prepare("INSERT INTO user_settings(user_id,theme,density,tone,radar_json,updated_at) VALUES('u','gone','x','y','not json','now')").run();
    expect(getUserSettings(db, "u")).toMatchObject({ theme: "midnight-studio", density: "airy", tone: "warm", radar: {} });
  });
});
