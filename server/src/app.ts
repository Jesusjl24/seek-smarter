import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type Database from "better-sqlite3";
import cron from "node-cron";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import {
  hashPassword,
  verifyPassword,
  createToken,
  readToken,
} from "./auth.js";
import { aiKeyName, aiModelName, hasAiKey, type Config } from "./config.js";
import { decodeRow } from "./db.js";
import { AIUnavailableError, chatJson } from "./ai.js";
import { saveUpload, resolveOwnedFile } from "./storage.js";
import {
  deleteDocumentRevision,
  deleteResumeUpload,
  replaceResumeFile,
  snapshotResumeRevision,
} from "./lib/uploads.js";
import {
  dislikedJobIds,
  publicPreferenceProfile,
  recordJobFeedback,
  resetPreferenceMemo,
  savePreferenceMemo,
} from "./lib/preferences.js";
import { seekUrl } from "./lib/jobUrl.js";
import { scrapeSeek } from "./lib/seekScrape.js";
import { scoreJob } from "./lib/scoreJob.js";
import { tailorResume, coverLetter } from "./lib/tailorDrafts.js";
import { loadJobDecisionTrail, loadLatestTrace } from "./lib/runTrace.js";
import {
  getAgentRunStatus,
  RunInProgressError,
  runExclusive,
  startAgentRun,
} from "./lib/agentRun.js";
import { getIntegrationsHealth } from "./lib/integrationsHealth.js";
import { ensureAccountDefaults, isOwnerAccount } from "./lib/ownerDefaults.js";
import { rescheduleCron, resolveSchedule } from "./cron.js";
import { PIPELINE_STATUSES, pickWritable } from "./lib/safeColumns.js";
import { clientIpFrom, LoginLimiter } from "./lib/loginLimiter.js";
import { getUserSettings, saveUserSettings } from "./lib/userSettings.js";
import { extractResumeText, ResumeTextError } from "./lib/resumeText.js";
import { structureResume } from "./lib/resumeProfile.js";
import { buildHome } from "./lib/home.js";
import { agentReply } from "./lib/agentChat.js";
import { applyAction, validateAction } from "./lib/agentActions.js";
import { computeInsights } from "./lib/market.js";
import {
  aiTakeaways,
  deleteBookmark,
  listBookmarks,
  saveBookmark,
} from "./lib/insightsAgent.js";
import {
  addCustomSource,
  deleteSource,
  listSources,
  updateSource,
} from "./lib/sources/store.js";
import {
  addDays,
  addEvent,
  DEFAULT_FOLLOW_UP_DAYS,
  followUpsDue,
  humanDate,
  isIsoDate,
  listEvents,
  localDate,
  recordStatusChange,
} from "./lib/applications.js";

export type AppEnv = {
  Variables: {
    user: { id: string; email: string };
    agentUserId: string | undefined;
  };
};
const now = () => new Date().toISOString();
const uuid = () => randomUUID();
const arrays = new Set([
  "target_titles",
  "target_industries",
  "excluded_titles",
  "excluded_industries",
  "locations",
  "work_arrangements",
  "work_types",
  "mandatory_qualifications",
  "dealbreakers",
  "skills_technical",
  "skills_soft",
  "education",
  "certifications",
  "previous_titles",
  "industries",
]);
const encode = (key: string, value: any) =>
  typeof value === "boolean"
    ? Number(value)
    : arrays.has(key) || (typeof value === "object" && value !== null)
      ? JSON.stringify(value)
      : value;
/**
 * Serve an uploaded file. Only PDFs and plain text render inline; everything else
 * downloads, so an uploaded HTML or SVG file can never run script on this origin.
 */
const fileResponse = (file: string) => {
  const ext = path.extname(file).toLowerCase();
  const inline: Record<string, string> = {
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
  };
  return new Response(fs.readFileSync(file), {
    headers: {
      "content-type": inline[ext] || "application/octet-stream",
      "content-disposition": inline[ext] ? "inline" : "attachment",
      "x-content-type-options": "nosniff",
    },
  });
};
const selectRows = (db: Database.Database, sql: string, ...args: any[]) =>
  db
    .prepare(sql)
    .all(...args)
    .map((r) => decodeRow(r));

export function createApp({
  db,
  config,
  agentToken,
}: {
  db: Database.Database;
  config: Config;
  agentToken: string;
}) {
  const app = new Hono<AppEnv>();
  const agentTokenHash = createHash("sha256").update(agentToken).digest("hex");
  const bindAgentUser = (userId: string) =>
    db
      .prepare(
        "INSERT INTO agent_token_bindings(token_hash,user_id,created_at) VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET user_id=excluded.user_id",
      )
      .run(agentTokenHash, userId, now());
  const resolveAgentUser = () => {
    if (config.agentUserId) {
      const configured = db
        .prepare("SELECT id FROM users WHERE id=?")
        .get(config.agentUserId) as any;
      if (!configured)
        return { error: "AGENT_USER_ID does not identify an existing user" };
      bindAgentUser(configured.id);
      return { userId: configured.id };
    }
    const binding = db
      .prepare(
        "SELECT b.user_id FROM agent_token_bindings b JOIN users u ON u.id=b.user_id WHERE b.token_hash=?",
      )
      .get(agentTokenHash) as any;
    if (binding) return { userId: binding.user_id };
    const users = db
      .prepare("SELECT id FROM users ORDER BY created_at")
      .all() as any[];
    if (!users.length) return {};
    if (users.length > 1)
      return {
        error:
          "Multiple users exist; set AGENT_USER_ID to select the account exposed to the agent",
      };
    bindAgentUser(users[0].id);
    return { userId: users[0].id };
  };
  const agentTokenDigest = createHash("sha256").update(agentToken).digest();
  const agentTokenMatches = (supplied: string | undefined) =>
    !!supplied &&
    timingSafeEqual(
      createHash("sha256").update(supplied).digest(),
      agentTokenDigest,
    );
  /** The oldest account owns app-wide settings such as the schedule. */
  const isOwner = (userId: string) => isOwnerAccount(db, userId);
  const today = () => localDate(config.pipelineCronTimezone);
  const jobOwned = (userId: string, jobId: string | null | undefined) =>
    !!jobId &&
    !!db
      .prepare("SELECT 1 FROM jobs WHERE id=? AND user_id=?")
      .get(jobId, userId);
  const loginLimiter = new LoginLimiter(10);
  const ipLimiter = new LoginLimiter(30);
  const clientIp = (c: Context<AppEnv>) =>
    clientIpFrom(c.req.header("x-forwarded-for"));

  app.use(
    "*",
    secureHeaders({
      // The SPA is served from the same origin; keep embedding to that origin only.
      xFrameOptions: "SAMEORIGIN",
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use("/api/*", cors({ origin: config.corsOrigin, credentials: true }));
  app.use("/api/agent/*", async (c, next) => {
    const supplied =
      c.req.header("authorization")?.replace(/^Bearer\s+/i, "") ||
      c.req.header("x-agent-token");
    if (!agentTokenMatches(supplied))
      return c.json({ error: "Unauthorized" }, 401);
    const resolved = resolveAgentUser();
    if (resolved.error) return c.json({ error: resolved.error }, 409);
    c.set("agentUserId", resolved.userId);
    if (resolved.userId)
      db.prepare(
        "INSERT INTO app_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      ).run(`agent_last_used:${resolved.userId}`, now(), now());
    return next();
  });
  app.onError((error, c) => {
    console.error(error);
    if (error instanceof AIUnavailableError)
      return c.json({ error: error.message, missing: error.missing }, 503);
    return c.json({ error: error.message || "Internal server error" }, 500);
  });

  app.post("/api/auth/signup", async (c) => {
    const body = await c.req.json();
    const email = String(body.email || "")
        .trim()
        .toLowerCase(),
      password = String(body.password || "");
    if (!/^\S+@\S+\.\S+$/.test(email))
      return c.json({ error: "Enter a valid email address" }, 400);
    if (password.length < 8)
      return c.json({ error: "Password must be at least 8 characters" }, 400);
    const count = (db.prepare("SELECT count(*) count FROM users").get() as any)
      .count;
    if (count > 0 && !config.authAllowSignup)
      return c.json({ error: "Signup is disabled" }, 403);
    const user = { id: uuid(), email };
    try {
      db.prepare(
        "INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,?,?)",
      ).run(user.id, email, await hashPassword(password), now());
      ensureAccountDefaults(db, user.id);
      db.prepare(
        "INSERT OR IGNORE INTO agent_token_bindings(token_hash,user_id,created_at) VALUES(?,?,?)",
      ).run(agentTokenHash, user.id, now());
    } catch {
      return c.json(
        { error: "An account with that email already exists" },
        409,
      );
    }
    const token = await createToken(user, config.jwtSecret);
    setCookie(c, "ss_session", token, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.secureCookies,
      maxAge: 2592000,
    });
    return c.json({ user }, 201);
  });
  app.post("/api/auth/login", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const emailKey = [`email:${email}`],
      ipKey = [`ip:${clientIp(c)}`];
    const wait = Math.max(
      loginLimiter.retryAfter(emailKey),
      ipLimiter.retryAfter(ipKey),
    );
    if (wait) {
      c.header("retry-after", String(wait));
      return c.json(
        { error: "Too many failed sign-in attempts. Try again later." },
        429,
      );
    }
    const row = db
      .prepare("SELECT * FROM users WHERE email=? COLLATE NOCASE")
      .get(email) as any;
    if (
      !row ||
      !(await verifyPassword(String(body.password || ""), row.password_hash))
    ) {
      loginLimiter.fail(emailKey);
      ipLimiter.fail(ipKey);
      return c.json({ error: "Invalid email or password" }, 401);
    }
    loginLimiter.succeed(emailKey);
    const user = { id: row.id, email: row.email };
    setCookie(c, "ss_session", await createToken(user, config.jwtSecret), {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.secureCookies,
      maxAge: 2592000,
    });
    return c.json({ user });
  });
  app.post("/api/auth/logout", (c) => {
    deleteCookie(c, "ss_session", { path: "/" });
    return c.json({ ok: true });
  });
  app.use("/api/*", async (c, next) => {
    if (
      ["/api/auth/signup", "/api/auth/login", "/api/auth/logout"].includes(
        c.req.path,
      ) ||
      c.req.path.startsWith("/api/agent/")
    )
      return next();
    const bearer = c.req.header("authorization")?.replace(/^Bearer\s+/i, "");
    const token = bearer || getCookie(c, "ss_session");
    if (!token) return c.json({ error: "Unauthorized" }, 401);
    try {
      c.set("user", await readToken(token, config.jwtSecret));
      return next();
    } catch {
      return c.json({ error: "Unauthorized" }, 401);
    }
  });
  app.get("/api/auth/me", (c) => c.json({ user: c.get("user") }));
  app.delete("/api/auth/account", (c) => {
    const u = c.get("user").id;
    db.prepare("DELETE FROM users WHERE id=?").run(u);
    const userDir = path.resolve(config.uploadDir, u);
    if (userDir.startsWith(path.resolve(config.uploadDir) + path.sep))
      fs.rmSync(userDir, { recursive: true, force: true });
    deleteCookie(c, "ss_session", {
      path: "/",
      secure: config.secureCookies,
      sameSite: "Lax",
    });
    return c.json({ ok: true });
  });
  app.get("/api/health/integrations", async (c) =>
    c.json(await getIntegrationsHealth(config)),
  );
  app.get("/uploads/*", async (c) => {
    const token =
      getCookie(c, "ss_session") ||
      c.req.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return c.json({ error: "Unauthorized" }, 401);
    try {
      const user = await readToken(token, config.jwtSecret),
        relative = c.req.path.replace(/^\/uploads\//, "");
      const file = resolveOwnedFile(config.uploadDir, user.id, relative);
      if (!file || !fs.existsSync(file))
        return c.json({ error: "Not found" }, 404);
      return fileResponse(file);
    } catch {
      return c.json({ error: "Unauthorized" }, 401);
    }
  });

  app.get("/api/jobs", (c) => {
    const u = c.get("user").id,
      status = c.req.query("status");
    const jobs = selectRows(
      db,
      `SELECT * FROM jobs WHERE user_id=? ${
        status
          ? `AND pipeline_status IN (${status
              .split(",")
              .map(() => "?")
              .join(",")})`
          : ""
      } ORDER BY date_scraped DESC`,
      u,
      ...(status?.split(",") || []),
    );
    const matches = selectRows(
      db,
      "SELECT * FROM job_matches WHERE user_id=?",
      u,
    );
    const map = new Map(matches.map((m: any) => [m.job_id, m]));
    return c.json(jobs.map((j: any) => ({ ...j, match: map.get(j.id) })));
  });
  app.get("/api/jobs/counts", (c) => {
    const rows = db
      .prepare(
        "SELECT pipeline_status,count(*) count FROM jobs WHERE user_id=? GROUP BY pipeline_status",
      )
      .all(c.get("user").id) as any[];
    const out: any = {
      inbox: 0,
      shortlist: 0,
      not_fit: 0,
      applied: 0,
      interview: 0,
      offer: 0,
      follow_ups_due: followUpsDue(db, c.get("user").id, today()),
    };
    for (const r of rows) {
      if (["not_fit", "rejected", "withdrawn"].includes(r.pipeline_status))
        out.not_fit += r.count;
      else if (["applied", "screening"].includes(r.pipeline_status))
        out.applied += r.count;
      else if (["interview", "final_interview"].includes(r.pipeline_status))
        out.interview += r.count;
      else if (r.pipeline_status in out) out[r.pipeline_status] += r.count;
    }
    return c.json(out);
  });
  app.post("/api/jobs/upsert", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json(),
      jobs = b.jobs || b;
    let newCount = 0,
      existingCount = 0;
    for (const j of jobs) {
      const old = db
        .prepare("SELECT id FROM jobs WHERE user_id=? AND seek_job_id=?")
        .get(u, j.seek_job_id) as any;
      if (old) {
        db.prepare(
          "UPDATE jobs SET date_scraped=?,updated_at=? WHERE id=? AND user_id=?",
        ).run(now(), now(), old.id, u);
        existingCount++;
      } else if (!/^SEEK Job #/.test(j.title) && j.company !== "View on SEEK") {
        db.prepare(
          "INSERT INTO jobs(id,user_id,seek_job_id,title,company,location,salary_range,work_type,work_arrangement,description_snippet,full_description,job_url,date_posted,date_scraped,pipeline_status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ).run(
          uuid(),
          u,
          j.seek_job_id,
          j.title,
          j.company,
          j.location || "",
          j.salary_range || null,
          j.work_type || null,
          j.work_arrangement || null,
          j.description_snippet || "",
          j.full_description || null,
          seekUrl(j) || "",
          j.date_posted || null,
          now(),
          "inbox",
          now(),
        );
        newCount++;
      }
    }
    return c.json({ newCount, existingCount });
  });
  app.post("/api/jobs/scrape", async (c) =>
    c.json(await scrapeSeek(config, await c.req.json())),
  );
  app.post("/api/jobs/status-bulk", async (c) => {
    const u = c.get("user").id,
      { jobIds, status } = await c.req.json();
    if (!PIPELINE_STATUSES.has(status))
      return c.json({ error: "Unknown status" }, 400);
    if (!Array.isArray(jobIds) || !jobIds.length) return c.json({ ok: true });
    const previous = db
      .prepare(
        `SELECT id,pipeline_status FROM jobs WHERE user_id=? AND id IN (${jobIds.map(() => "?").join(",")})`,
      )
      .all(u, ...jobIds) as Array<{ id: string; pipeline_status: string }>;
    db.transaction(() => {
      db.prepare(
        `UPDATE jobs SET pipeline_status=?,updated_at=? WHERE user_id=? AND id IN (${jobIds.map(() => "?").join(",")})`,
      ).run(status, now(), u, ...jobIds);
      for (const job of previous)
        recordStatusChange(db, u, job.id, job.pipeline_status, status, today());
    })();
    return c.json({ ok: true });
  });
  app.post("/api/jobs/:id/status", async (c) => {
    const { status } = await c.req.json();
    if (!PIPELINE_STATUSES.has(status))
      return c.json({ error: "Unknown status" }, 400);
    const u = c.get("user").id,
      id = c.req.param("id");
    const previous = db
      .prepare("SELECT pipeline_status FROM jobs WHERE id=? AND user_id=?")
      .get(id, u) as { pipeline_status: string } | undefined;
    if (!previous) return c.json({ error: "Not found" }, 404);
    db.transaction(() => {
      db.prepare(
        "UPDATE jobs SET pipeline_status=?,updated_at=?,auto_hidden_at=CASE WHEN ?='inbox' THEN NULL ELSE auto_hidden_at END,triage_source=CASE WHEN ?='inbox' THEN 'manual' ELSE triage_source END WHERE id=? AND user_id=?",
      ).run(status, now(), status, status, id, u);
      recordStatusChange(db, u, id, previous.pipeline_status, status, today());
    })();
    return c.json({ ok: true });
  });
  app.patch("/api/jobs/:id/notes", async (c) => {
    const { notes } = await c.req.json();
    db.prepare(
      "UPDATE jobs SET notes=?,updated_at=? WHERE id=? AND user_id=?",
    ).run(notes, now(), c.req.param("id"), c.get("user").id);
    return c.json({ ok: true });
  });
  app.patch("/api/jobs/:id/tracking", async (c) => {
    const u = c.get("user").id,
      id = c.req.param("id"),
      b = await c.req.json();
    if (!jobOwned(u, id)) return c.json({ error: "Not found" }, 404);
    const sets: string[] = [],
      args: unknown[] = [];
    for (const key of ["applied_at", "follow_up_at"] as const) {
      if (!(key in b)) continue;
      if (b[key] !== null && !isIsoDate(b[key]))
        return c.json({ error: `${key} must be a YYYY-MM-DD date` }, 400);
      sets.push(`${key}=?`);
      args.push(b[key]);
    }
    if (sets.length)
      db.prepare(
        `UPDATE jobs SET ${sets.join(",")},updated_at=? WHERE id=? AND user_id=?`,
      ).run(...args, now(), id, u);
    if ("follow_up_at" in b)
      addEvent(
        db,
        u,
        id,
        "follow_up_scheduled",
        b.follow_up_at
          ? `Follow up on ${humanDate(b.follow_up_at)}`
          : "Follow-up cleared",
      );
    return c.json(
      decodeRow(
        db
          .prepare(
            "SELECT id,pipeline_status,applied_at,follow_up_at FROM jobs WHERE id=? AND user_id=?",
          )
          .get(id, u),
      ),
    );
  });
  app.get("/api/jobs/:id/events", (c) => {
    const u = c.get("user").id,
      id = c.req.param("id");
    if (!jobOwned(u, id)) return c.json({ error: "Not found" }, 404);
    return c.json(listEvents(db, u, id));
  });
  app.post("/api/jobs/:id/events", async (c) => {
    const u = c.get("user").id,
      id = c.req.param("id"),
      b = await c.req.json();
    if (!jobOwned(u, id)) return c.json({ error: "Not found" }, 404);
    const note = String(b.note || "").trim();
    if (!note) return c.json({ error: "Write a note first" }, 400);
    addEvent(db, u, id, "note", note.slice(0, 2000));
    return c.json(listEvents(db, u, id), 201);
  });
  app.post("/api/jobs/:id/follow-up-done", async (c) => {
    const u = c.get("user").id,
      id = c.req.param("id"),
      b = await c.req.json().catch(() => ({}));
    if (!jobOwned(u, id)) return c.json({ error: "Not found" }, 404);
    const next =
      b.next_follow_up_at === null
        ? null
        : isIsoDate(b.next_follow_up_at)
          ? b.next_follow_up_at
          : addDays(today(), DEFAULT_FOLLOW_UP_DAYS);
    db.prepare(
      "UPDATE jobs SET follow_up_at=?,updated_at=? WHERE id=? AND user_id=?",
    ).run(next, now(), id, u);
    const note = String(b.note || "").trim();
    addEvent(
      db,
      u,
      id,
      "followed_up",
      [
        note,
        next ? `Next follow-up ${humanDate(next)}` : "No further follow-up",
      ]
        .filter(Boolean)
        .join(". "),
    );
    return c.json({ ok: true, follow_up_at: next });
  });
  app.delete("/api/jobs/:id", (c) => {
    db.prepare("DELETE FROM jobs WHERE id=? AND user_id=?").run(
      c.req.param("id"),
      c.get("user").id,
    );
    return c.json({ ok: true });
  });
  app.delete("/api/jobs", async (c) => {
    const { jobIds } = await c.req.json();
    if (jobIds?.length)
      db.prepare(
        `DELETE FROM jobs WHERE user_id=? AND id IN (${jobIds.map(() => "?").join(",")})`,
      ).run(c.get("user").id, ...jobIds);
    return c.json({ ok: true });
  });
  app.post("/api/jobs/:id/score", async (c) =>
    c.json(
      decodeRow(
        await scoreJob(db, config, c.get("user").id, c.req.param("id")),
      ),
    ),
  );
  app.post("/api/jobs/:id/match", async (c) => {
    const b = await c.req.json(),
      u = c.get("user").id;
    if (!jobOwned(u, c.req.param("id")))
      return c.json({ error: "Not found" }, 404);
    const row = {
      ...pickWritable(db, "job_matches", b, [
        "id",
        "user_id",
        "job_id",
        "scored_at",
      ]),
      id: uuid(),
      user_id: u,
      job_id: c.req.param("id"),
      scored_at: now(),
    };
    const keys = Object.keys(row);
    db.prepare(
      `INSERT INTO job_matches(${keys.join(",")}) VALUES(${keys.map(() => "?").join(",")}) ON CONFLICT(user_id,job_id,resume_profile_id) DO UPDATE SET match_score=excluded.match_score,recommendation=excluded.recommendation,reasoning=excluded.reasoning,scored_at=excluded.scored_at`,
    ).run(...keys.map((k) => encode(k, (row as any)[k])));
    return c.json(
      decodeRow(
        db
          .prepare("SELECT * FROM job_matches WHERE user_id=? AND job_id=?")
          .get(u, c.req.param("id")),
      ),
    );
  });
  app.get("/api/jobs/:id/artifacts", (c) =>
    c.json(
      selectRows(
        db,
        "SELECT * FROM job_artifacts WHERE user_id=? AND job_id=? ORDER BY created_at DESC",
        c.get("user").id,
        c.req.param("id"),
      ),
    ),
  );
  app.get("/api/artifacts", (c) => {
    const ids = (c.req.query("jobIds") || "").split(",").filter(Boolean);
    if (!ids.length) return c.json([]);
    return c.json(
      selectRows(
        db,
        `SELECT * FROM job_artifacts WHERE user_id=? AND job_id IN (${ids.map(() => "?")}) ORDER BY created_at DESC`,
        c.get("user").id,
        ...ids,
      ),
    );
  });
  app.post("/api/jobs/:id/artifacts", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    if (!jobOwned(u, c.req.param("id")))
      return c.json({ error: "Not found" }, 404);
    const row = {
      id: uuid(),
      user_id: u,
      job_id: c.req.param("id"),
      artifact_type: b.artifact_type,
      content: JSON.stringify(b.content),
      agent: b.agent,
      version: b.version,
      created_at: now(),
    };
    db.prepare(
      `INSERT INTO job_artifacts(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")})`,
    ).run(...Object.values(row));
    return c.json(decodeRow(row), 201);
  });
  app.post("/api/jobs/:id/tailor-resume", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    return c.json(await tailorResume(config, b.job, b.profile, b.match_score));
  });
  app.post("/api/jobs/:id/cover-letter", async (c) => {
    const b = await c.req.json();
    return c.json(
      await coverLetter(
        config,
        b.job,
        b.profile,
        b.match_score,
        b.tailored_highlights,
      ),
    );
  });

  app.get("/api/preferences", (c) =>
    c.json(
      decodeRow(
        db
          .prepare("SELECT * FROM candidate_preferences WHERE user_id=?")
          .get(c.get("user").id),
      ) || null,
    ),
  );
  app.put("/api/preferences", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    if (
      !(
        b.policy_review >= 0 &&
        b.policy_review < b.policy_strong &&
        b.policy_strong <= 100
      )
    )
      return c.json({ error: "Invalid score policy" }, 400);
    const row: Record<string, any> = {
      ...pickWritable(db, "candidate_preferences", b, [
        "user_id",
        "created_at",
        "updated_at",
      ]),
      user_id: u,
      created_at: now(),
      updated_at: now(),
    };
    const keys = Object.keys(row);
    db.prepare(
      `INSERT INTO candidate_preferences(${keys.join(",")}) VALUES(${keys.map(() => "?").join(",")}) ON CONFLICT(user_id) DO UPDATE SET ${keys
        .filter((k) => !["user_id", "created_at"].includes(k))
        .map((k) => `${k}=excluded.${k}`)
        .join(",")}`,
    ).run(...keys.map((k) => encode(k, row[k])));
    return c.json(
      decodeRow(
        db
          .prepare("SELECT * FROM candidate_preferences WHERE user_id=?")
          .get(u),
      ),
    );
  });

  app.get("/api/resume", (c) =>
    c.json(
      decodeRow(
        db
          .prepare("SELECT * FROM resume_profile WHERE user_id=?")
          .get(c.get("user").id),
      ) || null,
    ),
  );
  app.post("/api/resume/upload", async (c) => {
    const body = await c.req.parseBody(),
      file = body.file;
    if (!(file instanceof File))
      return c.json({ error: "file is required" }, 400);
    if (file.size > 10 * 1024 * 1024)
      return c.json({ error: "File too large" }, 400);
    return c.json({
      path: await saveUpload(config.uploadDir, c.get("user").id, file),
    });
  });
  app.post("/api/resume", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    replaceResumeFile(db, config.uploadDir, u, b.file_path || null);
    const existing = db
        .prepare("SELECT id FROM resume_profile WHERE user_id=?")
        .get(u) as any,
      row: Record<string, any> = {
        ...pickWritable(db, "resume_profile", b, [
          "id",
          "user_id",
          "updated_at",
          "created_at",
        ]),
        id: existing?.id || uuid(),
        user_id: u,
        updated_at: now(),
      };
    const keys = Object.keys(row);
    db.prepare(
      `INSERT INTO resume_profile(${keys.join(",")}) VALUES(${keys.map(() => "?").join(",")}) ON CONFLICT(user_id) DO UPDATE SET ${keys
        .filter((k) => !["id", "user_id"].includes(k))
        .map((k) => `${k}=excluded.${k}`)
        .join(",")}`,
    ).run(...keys.map((k) => encode(k, row[k])));
    snapshotResumeRevision(db, u, String(row.raw_text || ""));
    return c.json(
      decodeRow(
        db.prepare("SELECT * FROM resume_profile WHERE user_id=?").get(u),
      ),
    );
  });
  app.post("/api/resume/parse", async (c) => {
    const b = (await c.req.json().catch(() => ({}))) as {
      file_path?: string;
      text?: string;
    };
    // Prefer the uploaded file: read its real text on the server. Plain pasted text is also accepted.
    let rawText: string;
    try {
      if (b.file_path) {
        const file = resolveOwnedFile(
          config.uploadDir,
          c.get("user").id,
          String(b.file_path),
        );
        if (!file || !fs.existsSync(file))
          return c.json({ error: "Upload the file first" }, 404);
        rawText = await extractResumeText(file);
      } else {
        rawText = String(b.text || "")
          .trim()
          .slice(0, 60000);
        if (rawText.length < 40)
          return c.json(
            { error: "Paste at least a few lines of your resume" },
            400,
          );
      }
    } catch (error) {
      if (error instanceof ResumeTextError)
        return c.json({ error: error.message }, 422);
      throw error;
    }
    return c.json(await structureResume(config, rawText));
  });
  app.get("/api/resume/file", (c) => {
    const p = c.req.query("path") || "",
      file = resolveOwnedFile(config.uploadDir, c.get("user").id, p);
    if (!file || !fs.existsSync(file))
      return c.json({ error: "Not found" }, 404);
    return fileResponse(file);
  });
  app.delete("/api/resume", (c) => {
    const result = deleteResumeUpload(
      db,
      config.uploadDir,
      c.get("user").id,
      c.req.query("id") || null,
    );
    return result.ok
      ? c.json({ ok: true, active: result.active, promoted: result.promoted })
      : c.json({ error: "Not found" }, result.status as 404);
  });

  const cleanList = (value: unknown) =>
    Array.isArray(value)
      ? [...new Set(value.map((v) => String(v).trim()).filter(Boolean))].slice(
          0,
          10,
        )
      : null;
  app.get("/api/search-profiles", (c) =>
    c.json(
      selectRows(
        db,
        "SELECT * FROM search_profiles WHERE user_id=? ORDER BY created_at DESC",
        c.get("user").id,
      ),
    ),
  );
  app.post("/api/search-profiles", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    if (!String(b.name || "").trim())
      return c.json({ error: "Name is required" }, 400);
    const row = {
      id: uuid(),
      user_id: u,
      name: String(b.name).trim().slice(0, 120),
      target_titles: JSON.stringify(cleanList(b.target_titles) || []),
      locations: JSON.stringify(cleanList(b.locations) || []),
      salary_min: b.salary_min ?? null,
      active: 1,
      last_run_at: null,
      created_at: now(),
      updated_at: now(),
    };
    db.prepare(
      `INSERT INTO search_profiles(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")})`,
    ).run(...Object.values(row));
    return c.json(decodeRow(row), 201);
  });
  app.patch("/api/search-profiles/:id", async (c) => {
    const u = c.get("user").id,
      id = c.req.param("id"),
      b = await c.req.json();
    const existing = db
      .prepare("SELECT id FROM search_profiles WHERE id=? AND user_id=?")
      .get(id, u);
    if (!existing) return c.json({ error: "Not found" }, 404);
    const sets: string[] = [],
      args: unknown[] = [];
    if ("active" in b) (sets.push("active=?"), args.push(b.active ? 1 : 0));
    if ("name" in b) {
      const name = String(b.name || "").trim();
      if (!name) return c.json({ error: "Name is required" }, 400);
      (sets.push("name=?"), args.push(name.slice(0, 120)));
    }
    if ("target_titles" in b) {
      const titles = cleanList(b.target_titles);
      if (!titles?.length)
        return c.json({ error: "Add at least one target title" }, 400);
      (sets.push("target_titles=?"), args.push(JSON.stringify(titles)));
    }
    if ("locations" in b) {
      const locations = cleanList(b.locations);
      if (!locations) return c.json({ error: "Locations must be a list" }, 400);
      (sets.push("locations=?"), args.push(JSON.stringify(locations)));
    }
    if ("salary_min" in b) {
      const salary =
        b.salary_min === null || b.salary_min === ""
          ? null
          : Number(b.salary_min);
      if (salary !== null && !(Number.isFinite(salary) && salary >= 0))
        return c.json(
          { error: "Minimum salary must be a positive number" },
          400,
        );
      (sets.push("salary_min=?"), args.push(salary));
    }
    if (sets.length)
      db.prepare(
        `UPDATE search_profiles SET ${sets.join(",")},updated_at=? WHERE id=? AND user_id=?`,
      ).run(...args, now(), id, u);
    return c.json(
      decodeRow(
        db
          .prepare("SELECT * FROM search_profiles WHERE id=? AND user_id=?")
          .get(id, u),
      ),
    );
  });
  app.delete("/api/search-profiles/:id", (c) => {
    const result = db
      .prepare("DELETE FROM search_profiles WHERE id=? AND user_id=?")
      .run(c.req.param("id"), c.get("user").id);
    return result.changes
      ? c.json({ ok: true })
      : c.json({ error: "Not found" }, 404);
  });
  app.post("/api/pipeline/run", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    try {
      return c.json(
        await runExclusive(db, config, c.get("user").id, !!b.force),
      );
    } catch (error) {
      if (error instanceof RunInProgressError)
        return c.json({ error: error.message }, 409);
      throw error;
    }
  });

  const hydrateBriefing = (row: any) => {
    const briefing = decodeRow(row) as any;
    if (!briefing) return null;
    const hidden = new Set(dislikedJobIds(db, briefing.user_id));
    const ids = [
      ...briefing.recommended_job_ids,
      ...briefing.worth_a_look_job_ids,
    ];
    const jobs = ids.length
      ? selectRows(
          db,
          `SELECT j.id,j.title,j.company,j.salary_range,j.location,j.job_url,j.seek_job_id,j.pipeline_status,j.filter_reason,m.grade,m.why_apply,m.risks,m.chance_estimate FROM jobs j LEFT JOIN job_matches m ON m.job_id=j.id AND m.user_id=j.user_id WHERE j.user_id=? AND j.id IN (${ids.map(() => "?")})`,
          briefing.user_id,
          ...ids,
        ).map((job: any) => ({ ...job, job_url: seekUrl(job) }))
      : [];
    const byId = new Map(jobs.map((job: any) => [job.id, job]));
    const filtered_out_jobs = selectRows(
      db,
      "SELECT id,title,company,location,salary_range,job_url,seek_job_id,filter_reason FROM jobs WHERE user_id=? AND pipeline_status='not_fit' AND filter_reason IS NOT NULL ORDER BY auto_hidden_at DESC LIMIT 50",
      briefing.user_id,
    ).map((job: any) => ({ ...job, job_url: seekUrl(job) }));
    const visible = (id: string) => !hidden.has(id) && byId.get(id);
    return {
      ...briefing,
      recommendations: briefing.recommended_job_ids
        .map((id: string) => visible(id))
        .filter(Boolean),
      worth_a_look: briefing.worth_a_look_job_ids
        .map((id: string) => visible(id))
        .filter(Boolean),
      filtered_out_jobs,
    };
  };
  app.get("/api/briefings/latest", (c) => {
    const row = db
      .prepare(
        "SELECT * FROM briefings WHERE user_id=? ORDER BY generated_at DESC LIMIT 1",
      )
      .get(c.get("user").id);
    return c.json(hydrateBriefing(row));
  });
  app.get("/api/briefings", (c) =>
    c.json(
      selectRows(
        db,
        "SELECT id,briefing_date,generated_at,summary_text,stats FROM briefings WHERE user_id=? ORDER BY generated_at DESC",
        c.get("user").id,
      ),
    ),
  );
  app.get("/api/briefings/:id", (c) => {
    const row = db
      .prepare("SELECT * FROM briefings WHERE id=? AND user_id=?")
      .get(c.req.param("id"), c.get("user").id);
    return row
      ? c.json(hydrateBriefing(row))
      : c.json({ error: "Not found" }, 404);
  });
  app.get("/api/runs/latest/trace", (c) => {
    const trace = loadLatestTrace(db, c.get("user").id);
    return trace
      ? c.json({ schema_version: "1.0", trace })
      : c.json({ schema_version: "1.0", trace: null });
  });
  app.get("/api/jobs/:id/decision-trail", (c) => {
    const trail = loadJobDecisionTrail(db, c.get("user").id, c.req.param("id"));
    return trail
      ? c.json({ schema_version: "1.0", ...trail })
      : c.json({ error: "Not found" }, 404);
  });

  app.post("/api/jobs/:id/feedback", async (c) => {
    const result = recordJobFeedback(
      db,
      c.get("user").id,
      c.req.param("id"),
      await c.req.json(),
    );
    return result.ok
      ? c.json({ ok: true, action: result.action })
      : c.json({ error: result.error }, result.status as 400 | 404);
  });
  app.get("/api/learned-preferences", (c) =>
    c.json(publicPreferenceProfile(db, c.get("user").id)),
  );
  app.put("/api/learned-preferences", async (c) => {
    const b = await c.req.json();
    return c.json(
      publicPreferenceProfile(
        db,
        savePreferenceMemo(db, c.get("user").id, String(b.memo_text || ""))
          .user_id,
      ),
    );
  });
  app.post("/api/learned-preferences/reset", (c) =>
    c.json(
      publicPreferenceProfile(
        db,
        resetPreferenceMemo(db, c.get("user").id).user_id,
      ),
    ),
  );
  app.post("/api/jobs/:id/restore", (c) => {
    const u = c.get("user").id;
    db.prepare(
      "INSERT INTO job_feedback(id,user_id,job_id,action,reason,created_at) SELECT ?,user_id,id,'restore',filter_reason,? FROM jobs WHERE id=? AND user_id=?",
    ).run(uuid(), now(), c.req.param("id"), u);
    db.prepare(
      "UPDATE jobs SET pipeline_status='inbox',triage_source='manual',auto_hidden_at=NULL,filter_reason=NULL,updated_at=? WHERE id=? AND user_id=?",
    ).run(now(), c.req.param("id"), u);
    return c.json({ ok: true });
  });
  app.post("/api/agent-chat", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      messages?: unknown;
      context?: unknown;
    };
    return c.json(await agentReply(db, config, c.get("user").id, body));
  });
  app.post("/api/agent-chat/apply", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { action?: unknown };
    const action = validateAction(body.action);
    if (!action)
      return c.json(
        { error: "That change isn't something the agent can make" },
        400,
      );
    const result = applyAction(db, c.get("user").id, action);
    return result.ok ? c.json(result) : c.json({ error: result.error }, 400);
  });
  app.get("/api/agent-hub", (c) => {
    const u = c.get("user").id;
    const lastUsed = (
      db
        .prepare("SELECT value FROM app_settings WHERE key=?")
        .get(`agent_last_used:${u}`) as { value: string } | undefined
    )?.value;
    const bound = resolveAgentUser();
    return c.json({
      agents: [
        {
          id: "builtin",
          name: "Seek Smarter agent",
          kind: "builtin",
          can_chat: true,
          configured: hasAiKey(config),
          provider: config.aiProvider,
          model: aiModelName(config),
          missing: hasAiKey(config) ? null : aiKeyName(config),
        },
        {
          id: "external",
          name: "Your own agent",
          kind: "external",
          can_chat: false,
          configured: bound.userId === u,
          bound_to_you: bound.userId === u,
          last_used_at: lastUsed ?? null,
        },
      ],
      endpoints: [
        {
          method: "GET",
          path: "/api/agent/briefing/latest",
          what: "Latest briefing and top picks",
        },
        {
          method: "GET",
          path: "/api/agent/matches",
          what: "New A and B matches since a time",
        },
        { method: "POST", path: "/api/agent/run", what: "Start a search run" },
        {
          method: "GET",
          path: "/api/agent/run/status",
          what: "Whether a run is going",
        },
        {
          method: "GET",
          path: "/api/agent/runs/latest/trace",
          what: "How the last run decided",
        },
        {
          method: "POST",
          path: "/api/agent/jobs/:id/feedback",
          what: "Like, dislike, or pass on a job",
        },
        {
          method: "GET",
          path: "/api/agent/preferences",
          what: "Your preferences and learned memo",
        },
      ],
    });
  });
  app.get("/api/insights", (c) => {
    const u = c.get("user").id;
    return c.json(
      computeInsights(db, u, {
        category: c.req.query("category") || undefined,
        tone: getUserSettings(db, u).tone,
      }),
    );
  });
  app.post("/api/insights/takeaways", async (c) => {
    const u = c.get("user").id,
      b = (await c.req.json().catch(() => ({}))) as { category?: string };
    const tone = getUserSettings(db, u).tone;
    const insights = computeInsights(db, u, { category: b.category, tone });
    return c.json(await aiTakeaways(config, insights, tone));
  });
  app.get("/api/insights/bookmarks", (c) =>
    c.json(listBookmarks(db, c.get("user").id)),
  );
  app.post("/api/insights/bookmarks", async (c) => {
    const result = saveBookmark(
      db,
      c.get("user").id,
      (await c.req.json().catch(() => ({}))) as Record<string, unknown>,
    );
    return result.ok
      ? c.json(result.bookmarks, 201)
      : c.json({ error: result.error }, 400);
  });
  app.delete("/api/insights/bookmarks/:id", (c) =>
    deleteBookmark(db, c.get("user").id, c.req.param("id"))
      ? c.json({ ok: true })
      : c.json({ error: "Not found" }, 404),
  );
  app.get("/api/sources", (c) => c.json(listSources(db, c.get("user").id)));
  app.post("/api/sources", async (c) => {
    const result = addCustomSource(
      db,
      c.get("user").id,
      (await c.req.json().catch(() => ({}))) as Record<string, unknown>,
    );
    return result.ok
      ? c.json(result.source, 201)
      : c.json({ error: result.error }, result.status as 400 | 409);
  });
  app.patch("/api/sources/:id", async (c) => {
    const result = updateSource(
      db,
      c.get("user").id,
      c.req.param("id"),
      (await c.req.json().catch(() => ({}))) as Record<string, unknown>,
    );
    return result.ok
      ? c.json(result.source)
      : c.json({ error: result.error }, result.status as 400 | 404);
  });
  app.delete("/api/sources/:id", (c) => {
    const result = deleteSource(db, c.get("user").id, c.req.param("id"));
    return result.ok
      ? c.json({ ok: true })
      : c.json({ error: result.error }, result.status as 400 | 404);
  });
  app.get("/api/home", (c) => c.json(buildHome(db, config, c.get("user").id)));
  app.get("/api/user-settings", (c) =>
    c.json(getUserSettings(db, c.get("user").id)),
  );
  app.put("/api/user-settings", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object")
      return c.json({ error: "Send a JSON object" }, 400);
    const result = saveUserSettings(db, c.get("user").id, body);
    return result.ok
      ? c.json(result.settings)
      : c.json({ error: result.error }, 400);
  });
  app.get("/api/setup-status", (c) => {
    const u = c.get("user").id;
    const prefs = decodeRow(
      db.prepare("SELECT * FROM candidate_preferences WHERE user_id=?").get(u),
    ) as any;
    const resume = db
      .prepare("SELECT raw_text FROM resume_profile WHERE user_id=?")
      .get(u) as { raw_text: string } | undefined;
    const searches = (
      db
        .prepare(
          "SELECT count(*) n FROM search_profiles WHERE user_id=? AND active=1",
        )
        .get(u) as { n: number }
    ).n;
    const plan = resolveSchedule(db, config);
    return c.json({
      has_resume: !!resume?.raw_text?.trim(),
      active_searches: searches,
      has_target_titles: !!prefs?.target_titles?.length,
      has_salary_floor: prefs?.salary_min != null,
      ai_configured: hasAiKey(config),
      scraper_configured: !!config.firecrawlApiKey,
      schedule:
        plan.action === "schedule"
          ? {
              paused: false,
              expression: plan.expression,
              timezone: plan.timezone,
            }
          : { paused: true, expression: null, timezone: null },
    });
  });
  app.get("/api/settings/schedule", (c) =>
    c.json({
      pipeline_cron:
        (
          db
            .prepare("SELECT value FROM app_settings WHERE key='pipeline_cron'")
            .get() as any
        )?.value || config.pipelineCron,
      pipeline_timezone:
        (
          db
            .prepare(
              "SELECT value FROM app_settings WHERE key='pipeline_timezone'",
            )
            .get() as any
        )?.value || config.pipelineCronTimezone,
    }),
  );
  app.put("/api/settings/schedule", async (c) => {
    if (!isOwner(c.get("user").id))
      return c.json(
        { error: "Only the owner account can change the run schedule" },
        403,
      );
    const b = await c.req.json();
    if (
      b.pipeline_cron &&
      String(b.pipeline_cron).toLowerCase() !== "off" &&
      !cron.validate(String(b.pipeline_cron))
    )
      return c.json({ error: "Invalid cron expression" }, 400);
    if (b.pipeline_timezone) {
      try {
        new Intl.DateTimeFormat("en-AU", {
          timeZone: String(b.pipeline_timezone),
        });
      } catch {
        return c.json({ error: "Unknown timezone" }, 400);
      }
    }
    for (const [key, value] of [
      ["pipeline_cron", b.pipeline_cron],
      ["pipeline_timezone", b.pipeline_timezone],
    ])
      if (value)
        db.prepare(
          "INSERT INTO app_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        ).run(key, value, now());
    rescheduleCron(db, config);
    return c.json({ ok: true, restart_required: false });
  });

  app.get("/api/documents/workspace", (c) => {
    const u = c.get("user").id,
      jobs = selectRows(
        db,
        "SELECT id,title,company FROM jobs WHERE user_id=?",
        u,
      ),
      revisions = selectRows(
        db,
        "SELECT * FROM document_revisions WHERE user_id=? ORDER BY created_at DESC",
        u,
      ),
      masterRev = decodeRow(
        db
          .prepare(
            "SELECT * FROM resume_revisions WHERE user_id=? ORDER BY revision_number DESC LIMIT 1",
          )
          .get(u),
      ) as any,
      profile = decodeRow(
        db.prepare("SELECT * FROM resume_profile WHERE user_id=?").get(u),
      ) as any;
    return c.json({
      master:
        masterRev || profile
          ? {
              revision_id: masterRev?.id || null,
              profile_id: profile?.id || null,
              revision_number: masterRev?.revision_number || null,
              raw_text: masterRev?.raw_text || profile?.raw_text || "",
              approved_at: masterRev?.approved_at || null,
              file_name: profile?.file_name || null,
              updated_at: profile?.updated_at || null,
            }
          : null,
      tailoredResumes: revisions
        .filter((r: any) => r.document_type === "resume")
        .map((r: any) => ({
          ...r,
          job: jobs.find((j: any) => j.id === r.job_id) || null,
        })),
      coverLetters: revisions
        .filter((r: any) => r.document_type === "cover_letter")
        .map((r: any) => ({
          ...r,
          job: jobs.find((j: any) => j.id === r.job_id) || null,
        })),
      packages: selectRows(
        db,
        "SELECT * FROM application_packages WHERE user_id=?",
        u,
      ),
      facts: selectRows(db, "SELECT * FROM candidate_facts WHERE user_id=?", u),
      jobs,
    });
  });
  app.post("/api/documents/generate", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    if (b.job_id && !jobOwned(u, b.job_id))
      return c.json({ error: "Not found" }, 404);
    if (!["resume", "cover_letter"].includes(b.document_type))
      return c.json({ error: "Unknown document type" }, 400);
    const hash = createHash("sha256")
        .update(JSON.stringify(b.content))
        .digest("hex"),
      n = (
        db
          .prepare(
            "SELECT coalesce(max(revision_number),0)+1 n FROM document_revisions WHERE user_id=? AND job_id IS ? AND document_type=?",
          )
          .get(u, b.job_id || null, b.document_type) as any
      ).n,
      row = {
        id: uuid(),
        user_id: u,
        job_id: b.job_id || null,
        document_type: b.document_type,
        revision_number: n,
        label: b.label || null,
        content: JSON.stringify(b.content),
        content_hash: hash,
        truth_check_status: "passed",
        truth_check: JSON.stringify({ status: "passed", issues: [] }),
        approval_status: "pending",
        source_resume_revision_id: b.source_resume_revision_id || null,
        supersedes_revision_id: b.supersedes_revision_id || null,
        storage_path: null,
        agent_version: b.agent_version || null,
        created_at: now(),
        updated_at: now(),
      };
    db.prepare(
      `INSERT INTO document_revisions(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")})`,
    ).run(...Object.values(row));
    return c.json({
      revision: decodeRow(row),
      truth_check: { status: "passed", issues: [] },
      preview_lines: [],
    });
  });
  for (const decision of ["approve", "reject"] as const)
    app.post(`/api/documents/:id/${decision}`, async (c) => {
      const u = c.get("user").id,
        b = await c.req.json(),
        rev = db
          .prepare("SELECT * FROM document_revisions WHERE id=? AND user_id=?")
          .get(c.req.param("id"), u) as any;
      if (!rev) return c.json({ error: "Not found" }, 404);
      if (b.expectedHash && b.expectedHash !== rev.content_hash)
        return c.json({ error: "Document changed" }, 409);
      const status = decision === "approve" ? "approved" : "rejected";
      db.prepare(
        "UPDATE document_revisions SET approval_status=?,updated_at=? WHERE id=? AND user_id=?",
      ).run(status, now(), rev.id, u);
      db.prepare("INSERT INTO approval_decisions VALUES(?,?,?,?,?,?,?)").run(
        uuid(),
        u,
        "document_revision",
        rev.id,
        status,
        b.expectedHash || null,
        b.comment || null,
        now(),
      );
      return c.json({ ok: true, status });
    });
  app.post("/api/documents/package", async (c) => {
    const u = c.get("user").id,
      b = await c.req.json();
    if (!jobOwned(u, b.jobId)) return c.json({ error: "Not found" }, 404);
    // Read each revision from the database; never trust approval state sent by the browser.
    const loadRevision = (id: unknown, type: string) =>
      id
        ? ((db
            .prepare(
              "SELECT * FROM document_revisions WHERE id=? AND user_id=? AND (job_id=? OR job_id IS NULL) AND document_type=?",
            )
            .get(String(id), u, b.jobId, type) as
            | Record<string, unknown>
            | undefined) ?? false)
        : null;
    const resume = loadRevision(b.resumeRevision?.id, "resume"),
      letter = loadRevision(b.coverLetterRevision?.id, "cover_letter");
    if (resume === false || letter === false)
      return c.json({ error: "Revision not found" }, 404);
    if ([resume, letter].some((r) => r && r.approval_status !== "approved"))
      return c.json({ error: "Only approved revisions can be attached" }, 400);
    const hash = createHash("sha256")
        .update(
          [
            b.jobId,
            resume?.content_hash || "",
            letter?.content_hash || "",
          ].join("|"),
        )
        .digest("hex"),
      existing = db
        .prepare(
          "SELECT id FROM application_packages WHERE user_id=? AND job_id=?",
        )
        .get(u, b.jobId) as any,
      row = {
        id: existing?.id || uuid(),
        user_id: u,
        job_id: b.jobId,
        resume_document_revision_id: resume?.id || null,
        cover_letter_document_revision_id: letter?.id || null,
        resume_content_hash: resume?.content_hash || null,
        cover_letter_content_hash: letter?.content_hash || null,
        checklist: JSON.stringify([
          { item: "Tailored resume approved", done: !!resume },
          { item: "Cover letter approved", done: !!letter },
        ]),
        package_hash: hash,
        status: resume && letter ? "ready" : "draft",
        created_at: now(),
        updated_at: now(),
      };
    db.prepare(
      `INSERT INTO application_packages(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => "?")}) ON CONFLICT(job_id) DO UPDATE SET resume_document_revision_id=excluded.resume_document_revision_id,cover_letter_document_revision_id=excluded.cover_letter_document_revision_id,resume_content_hash=excluded.resume_content_hash,cover_letter_content_hash=excluded.cover_letter_content_hash,checklist=excluded.checklist,package_hash=excluded.package_hash,status=excluded.status,updated_at=excluded.updated_at`,
    ).run(...Object.values(row));
    return c.json(
      decodeRow(
        db
          .prepare(
            "SELECT * FROM application_packages WHERE user_id=? AND job_id=?",
          )
          .get(u, b.jobId),
      ),
    );
  });
  app.post("/api/documents/:id/truth-approve", (c) => {
    db.prepare(
      "UPDATE document_revisions SET truth_check_status='manually_approved',updated_at=? WHERE id=? AND user_id=?",
    ).run(now(), c.req.param("id"), c.get("user").id);
    return c.json({ ok: true });
  });
  app.get("/api/documents/file", (c) => {
    const file = resolveOwnedFile(
      config.uploadDir,
      c.get("user").id,
      c.req.query("path") || "",
    );
    if (!file || !fs.existsSync(file))
      return c.json({ error: "Not found" }, 404);
    return new Response(fs.readFileSync(file), {
      headers: { "content-disposition": "attachment" },
    });
  });
  app.delete("/api/documents/:id", (c) => {
    const result = deleteDocumentRevision(
      db,
      config.uploadDir,
      c.get("user").id,
      c.req.param("id"),
    );
    return result.ok
      ? c.json({ ok: true })
      : c.json({ error: "Not found" }, result.status as 404);
  });

  app.get("/api/assistant/snapshot", (c) =>
    c.json({
      documentRevisions: selectRows(
        db,
        "SELECT job_id,document_type,approval_status FROM document_revisions WHERE user_id=? AND approval_status IN ('pending','approved')",
        c.get("user").id,
      ),
    }),
  );
  app.get("/api/agent/matches", (c) => {
    const resolved = { userId: c.get("agentUserId") };
    const since = c.req.query("since") || "1970-01-01T00:00:00.000Z",
      min = c.req.query("min_grade") || "B",
      grades = min === "A" ? ["A"] : ["A", "B"];
    if (!resolved.userId)
      return c.json({ schema_version: "1.0", matches: [], next_since: since });
    const hidden = new Set(dislikedJobIds(db, resolved.userId));
    const rows = selectRows(
      db,
      `SELECT j.id job_id,j.title,j.company,j.location,j.job_url,j.seek_job_id,j.pipeline_status,m.grade,m.why_apply,m.match_score score,m.scored_at FROM job_matches m JOIN jobs j ON j.id=m.job_id WHERE m.user_id=? AND j.user_id=? AND j.pipeline_status IN ('inbox','shortlist') AND m.scored_at>? AND m.grade IN (${grades.map(() => "?")}) ORDER BY m.scored_at`,
      resolved.userId,
      resolved.userId,
      since,
      ...grades,
    )
      .map((row: any) => ({ ...row, job_url: seekUrl(row) }))
      .filter((row: any) => !hidden.has(row.job_id));
    return c.json({
      schema_version: "1.0",
      matches: rows,
      next_since: rows.length ? (rows.at(-1) as any).scored_at : since,
    });
  });
  app.get("/api/agent/briefing/latest", (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({
        schema_version: "1.0",
        briefing: null,
        recommendations: [],
      });
    const hydrated: any = hydrateBriefing(
      db
        .prepare(
          "SELECT * FROM briefings WHERE user_id=? ORDER BY generated_at DESC LIMIT 1",
        )
        .get(resolved.userId),
    );
    if (!hydrated)
      return c.json({
        schema_version: "1.0",
        briefing: null,
        recommendations: [],
      });
    return c.json({
      schema_version: "1.0",
      briefing: {
        briefing_date: hydrated.briefing_date,
        summary_text: hydrated.summary_text,
        market_notes: hydrated.market_notes,
        stats: hydrated.stats,
        generated_at: hydrated.generated_at,
      },
      recommendations: hydrated.recommendations,
      follow_ups_due: followUpsDue(db, resolved.userId, today()),
    });
  });
  app.post("/api/agent/run", async (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({ error: "No user is bound to the agent token" }, 409);
    const b = await c.req.json().catch(() => ({}));
    const result = startAgentRun(db, config, resolved.userId, !!b.force);
    return c.json(result.body, result.status);
  });
  app.get("/api/agent/run/status", (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({ error: "No user is bound to the agent token" }, 409);
    return c.json({
      schema_version: "1.0",
      ...getAgentRunStatus(resolved.userId),
    });
  });
  app.get("/api/agent/runs/latest/trace", (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({ error: "No user is bound to the agent token" }, 409);
    const trace = loadLatestTrace(db, resolved.userId);
    return c.json({ schema_version: "1.0", trace });
  });
  app.post("/api/agent/jobs/:id/feedback", async (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({ error: "No user is bound to the agent token" }, 409);
    const result = recordJobFeedback(
      db,
      resolved.userId,
      c.req.param("id"),
      await c.req.json().catch(() => ({})),
    );
    return result.ok
      ? c.json({ schema_version: "1.0", ok: true, action: result.action })
      : c.json({ error: result.error }, result.status as 400 | 404);
  });
  app.get("/api/agent/preferences", (c) => {
    const resolved = { userId: c.get("agentUserId") };
    if (!resolved.userId)
      return c.json({ error: "No user is bound to the agent token" }, 409);
    return c.json({
      schema_version: "1.0",
      ...publicPreferenceProfile(db, resolved.userId),
    });
  });

  return app;
}
