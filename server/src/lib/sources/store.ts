import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { BUILTIN_ADAPTERS } from "./registry.js";

export const FREQUENCIES = ["daily", "weekly", "manual"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export interface Source {
  id: string;
  source_key: string;
  name: string;
  kind: "builtin" | "custom";
  url: string | null;
  enabled: boolean;
  frequency: Frequency;
  status: "active" | "not_active";
  supported: boolean;
  jobs_collected: number;
  last_run_at: string | null;
  created_at: string;
}

type Row = Omit<
  Source,
  "enabled" | "supported" | "jobs_collected" | "last_run_at"
> & { enabled: number };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Every account gets SEEK as its first source. */
export function ensureDefaultSources(db: Database.Database, userId: string) {
  const now = new Date().toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO sources(id,user_id,source_key,name,kind,url,enabled,frequency,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
  ).run(
    randomUUID(),
    userId,
    "seek",
    "SEEK",
    "builtin",
    "https://www.seek.com.au",
    1,
    "daily",
    "active",
    now,
    now,
  );
}

export function listSources(db: Database.Database, userId: string): Source[] {
  ensureDefaultSources(db, userId);
  const rows = db
    .prepare(
      "SELECT id,source_key,name,kind,url,enabled,frequency,status,created_at FROM sources WHERE user_id=? ORDER BY kind='custom', created_at",
    )
    .all(userId) as Row[];
  const lastRun = (
    db
      .prepare(
        "SELECT max(started_at) d FROM run_traces WHERE user_id=? AND status='completed'",
      )
      .get(userId) as { d: string | null }
  ).d;
  return rows.map((r) => ({
    ...r,
    enabled: !!r.enabled,
    supported: !!BUILTIN_ADAPTERS[r.source_key],
    jobs_collected: (
      db
        .prepare("SELECT count(*) n FROM jobs WHERE user_id=? AND source=?")
        .get(userId, r.source_key) as { n: number }
    ).n,
    last_run_at: BUILTIN_ADAPTERS[r.source_key] ? lastRun : null,
  }));
}

export function getSource(
  db: Database.Database,
  userId: string,
  key: string,
): Source | undefined {
  return listSources(db, userId).find((s) => s.source_key === key);
}

/** Keys of sources whose jobs should appear in the feed. */
export function enabledSourceKeys(
  db: Database.Database,
  userId: string,
): string[] {
  return listSources(db, userId)
    .filter((s) => s.enabled)
    .map((s) => s.source_key);
}

export function updateSource(
  db: Database.Database,
  userId: string,
  id: string,
  patch: Record<string, unknown>,
) {
  const existing = db
    .prepare("SELECT id FROM sources WHERE id=? AND user_id=?")
    .get(id, userId);
  if (!existing) return { ok: false as const, status: 404, error: "Not found" };
  const sets: string[] = [],
    args: unknown[] = [];
  if ("enabled" in patch) {
    sets.push("enabled=?");
    args.push(patch.enabled ? 1 : 0);
  }
  if ("frequency" in patch) {
    if (!FREQUENCIES.includes(patch.frequency as Frequency))
      return {
        ok: false as const,
        status: 400,
        error: `frequency must be one of: ${FREQUENCIES.join(", ")}`,
      };
    sets.push("frequency=?");
    args.push(patch.frequency);
  }
  if (sets.length)
    db.prepare(
      `UPDATE sources SET ${sets.join(",")},updated_at=? WHERE id=? AND user_id=?`,
    ).run(...args, new Date().toISOString(), id, userId);
  return {
    ok: true as const,
    source: listSources(db, userId).find((s) => s.id === id)!,
  };
}

/** Save a site the user wants watched later. It stays "not active" until an adapter exists. */
export function addCustomSource(
  db: Database.Database,
  userId: string,
  body: Record<string, unknown>,
) {
  const name = String(body.name || "")
    .trim()
    .slice(0, 80);
  if (!name)
    return { ok: false as const, status: 400, error: "Give the site a name" };
  let url: URL;
  try {
    url = new URL(String(body.url || "").trim());
  } catch {
    return {
      ok: false as const,
      status: 400,
      error: "Enter a full web address, starting with https://",
    };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return {
      ok: false as const,
      status: 400,
      error: "Enter a full web address, starting with https://",
    };
  if (/(^|\.)seek\.com\.au$/i.test(url.hostname))
    return {
      ok: false as const,
      status: 400,
      error: "SEEK is already a built-in source",
    };
  const count = (
    db
      .prepare(
        "SELECT count(*) n FROM sources WHERE user_id=? AND kind='custom'",
      )
      .get(userId) as { n: number }
  ).n;
  if (count >= 20)
    return {
      ok: false as const,
      status: 400,
      error: "You can save up to 20 sites",
    };
  const key =
    `custom:${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, "")}`.slice(
      0,
      200,
    );
  if (
    db
      .prepare("SELECT 1 FROM sources WHERE user_id=? AND source_key=?")
      .get(userId, key)
  )
    return {
      ok: false as const,
      status: 409,
      error: "That site is already saved",
    };
  const now = new Date().toISOString();
  const id = randomUUID();
  db.prepare(
    "INSERT INTO sources(id,user_id,source_key,name,kind,url,enabled,frequency,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
  ).run(
    id,
    userId,
    key,
    name,
    "custom",
    url.toString(),
    0,
    "daily",
    "not_active",
    now,
    now,
  );
  return {
    ok: true as const,
    source: listSources(db, userId).find((s) => s.id === id)!,
  };
}

export function deleteSource(
  db: Database.Database,
  userId: string,
  id: string,
) {
  const row = db
    .prepare("SELECT kind FROM sources WHERE id=? AND user_id=?")
    .get(id, userId) as { kind: string } | undefined;
  if (!row) return { ok: false as const, status: 404, error: "Not found" };
  if (row.kind !== "custom")
    return {
      ok: false as const,
      status: 400,
      error: "Built-in sources can be turned off but not removed",
    };
  db.prepare("DELETE FROM sources WHERE id=? AND user_id=?").run(id, userId);
  return { ok: true as const };
}

/**
 * Whether the scheduler should run this user's searches now. SEEK's frequency
 * decides: daily runs every scheduled time, weekly once a week, manual never.
 */
export function shouldRunScheduled(
  db: Database.Database,
  userId: string,
  now = new Date(),
): { run: boolean; reason?: string } {
  const seek = getSource(db, userId, "seek");
  if (!seek) return { run: true };
  if (!seek.enabled) return { run: false, reason: "SEEK is turned off" };
  if (seek.frequency === "manual")
    return { run: false, reason: "searches are set to manual" };
  if (
    seek.frequency === "weekly" &&
    seek.last_run_at &&
    now.getTime() - new Date(seek.last_run_at).getTime() <
      WEEK_MS - 60 * 60 * 1000
  )
    return { run: false, reason: "weekly search already ran this week" };
  return { run: true };
}
