import type Database from "better-sqlite3";
import { decodeRow } from "../db.js";
import {
  getUserSettings,
  saveUserSettings,
  THEMES,
  TONES,
} from "./userSettings.js";
import { FREQUENCIES, getSource, updateSource } from "./sources/store.js";

/**
 * Everything the chat agent is allowed to change. The agent only PROPOSES these;
 * the user taps Apply. Nothing here applies to jobs or contacts anyone.
 */
export type AgentAction =
  | { type: "set_salary_floor"; amount: number | null }
  | { type: "set_freshness"; days: number | null }
  | { type: "set_work_modes"; modes: string[] }
  | { type: "add_target_title"; title: string }
  | { type: "remove_target_title"; title: string }
  | { type: "pause_source"; source: string }
  | { type: "resume_source"; source: string }
  | { type: "set_source_frequency"; source: string; frequency: string }
  | { type: "pause_saved_search"; name: string }
  | { type: "resume_saved_search"; name: string }
  | { type: "set_theme"; theme: string }
  | { type: "set_tone"; tone: string };

export const ACTION_TYPES = [
  "set_salary_floor",
  "set_freshness",
  "set_work_modes",
  "add_target_title",
  "remove_target_title",
  "pause_source",
  "resume_source",
  "set_source_frequency",
  "pause_saved_search",
  "resume_saved_search",
  "set_theme",
  "set_tone",
] as const;

const FRESHNESS = [1, 3, 7, 14, 30];
const MODES = ["Remote", "Hybrid", "On-site"];
const str = (v: unknown, max = 120) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** Check and normalise a proposed action. Returns null for anything not on the whitelist. */
export function validateAction(raw: unknown): AgentAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case "set_salary_floor": {
      if (a.amount === null) return { type: "set_salary_floor", amount: null };
      const n = Number(a.amount);
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return null;
      return {
        type: "set_salary_floor",
        amount: Math.round(n < 1000 ? n * 1000 : n),
      };
    }
    case "set_freshness": {
      if (a.days === null) return { type: "set_freshness", days: null };
      const n = Number(a.days);
      if (!Number.isFinite(n) || n <= 0) return null;
      const nearest = FRESHNESS.reduce(
        (best, d) => (Math.abs(d - n) < Math.abs(best - n) ? d : best),
        FRESHNESS[0],
      );
      return { type: "set_freshness", days: nearest };
    }
    case "set_work_modes": {
      if (!Array.isArray(a.modes)) return null;
      const modes = MODES.filter((m) =>
        (a.modes as unknown[]).some(
          (x) =>
            String(x)
              .toLowerCase()
              .replace(/[^a-z]/g, "") ===
            m.toLowerCase().replace(/[^a-z]/g, ""),
        ),
      );
      return { type: "set_work_modes", modes };
    }
    case "add_target_title":
    case "remove_target_title": {
      const title = str(a.title, 80);
      return title ? { type: a.type, title } : null;
    }
    case "pause_source":
    case "resume_source": {
      const source = str(a.source).toLowerCase() || "seek";
      return source === "seek" ? { type: a.type, source } : null;
    }
    case "set_source_frequency": {
      const frequency = str(a.frequency).toLowerCase();
      return (FREQUENCIES as readonly string[]).includes(frequency)
        ? { type: "set_source_frequency", source: "seek", frequency }
        : null;
    }
    case "pause_saved_search":
    case "resume_saved_search": {
      const name = str(a.name);
      return name ? { type: a.type, name } : null;
    }
    case "set_theme": {
      const theme = str(a.theme).toLowerCase().replace(/\s+/g, "-");
      return (THEMES as readonly string[]).includes(theme)
        ? { type: "set_theme", theme }
        : null;
    }
    case "set_tone": {
      const tone = str(a.tone).toLowerCase();
      const mapped = /direct|concise/.test(tone)
        ? "direct"
        : /warm|encourag/.test(tone)
          ? "warm"
          : tone;
      return (TONES as readonly string[]).includes(mapped)
        ? { type: "set_tone", tone: mapped }
        : null;
    }
    default:
      return null;
  }
}

const money = (n: number) => `$${Math.round(n / 1000)}k`;

/** One plain sentence describing what applying the action will do. */
export function describeAction(a: AgentAction): string {
  switch (a.type) {
    case "set_salary_floor":
      return a.amount
        ? `Set your salary floor to ${money(a.amount)} (also used by your next search)`
        : "Remove your salary floor";
    case "set_freshness":
      return a.days
        ? `Only show roles posted in the last ${a.days === 1 ? "24 hours" : `${a.days} days`}`
        : "Show roles of any age";
    case "set_work_modes":
      return a.modes.length
        ? `Only show ${a.modes.join(" or ")} roles`
        : "Show every work mode";
    case "add_target_title":
      return `Add “${a.title}” to your target titles`;
    case "remove_target_title":
      return `Remove “${a.title}” from your target titles`;
    case "pause_source":
      return "Pause SEEK searches";
    case "resume_source":
      return "Turn SEEK searches back on";
    case "set_source_frequency":
      return a.frequency === "manual"
        ? "Only search SEEK when you press Run now"
        : a.frequency === "weekly"
          ? "Search SEEK once a week"
          : "Search SEEK on every scheduled run";
    case "pause_saved_search":
      return `Pause the saved search “${a.name}”`;
    case "resume_saved_search":
      return `Turn the saved search “${a.name}” back on`;
    case "set_theme":
      return `Switch to the ${a.theme
        .split("-")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" ")} theme`;
    case "set_tone":
      return a.tone === "direct"
        ? "Use a direct, concise tone"
        : "Use a warm, encouraging tone";
  }
}

type Prefs = {
  target_titles: string[];
  work_arrangements: string[];
  salary_min: number | null;
};

/** Apply a validated action for this user. Returns a short confirmation, or an error. */
export function applyAction(
  db: Database.Database,
  userId: string,
  action: AgentAction,
):
  | { ok: true; summary: string; settings?: ReturnType<typeof getUserSettings> }
  | { ok: false; error: string } {
  const prefs = (decodeRow(
    db
      .prepare(
        "SELECT target_titles,work_arrangements,salary_min FROM candidate_preferences WHERE user_id=?",
      )
      .get(userId),
  ) || { target_titles: [], work_arrangements: [], salary_min: null }) as Prefs;
  const now = new Date().toISOString();
  const setPrefs = (
    col: "salary_min" | "target_titles" | "work_arrangements",
    value: unknown,
  ) => {
    db.prepare(
      "INSERT INTO candidate_preferences(user_id,created_at,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO NOTHING",
    ).run(userId, now, now);
    db.prepare(
      `UPDATE candidate_preferences SET ${col}=?,updated_at=? WHERE user_id=?`,
    ).run(
      typeof value === "object" && value !== null
        ? JSON.stringify(value)
        : value,
      now,
      userId,
    );
  };
  const search = (name: string) =>
    db
      .prepare(
        "SELECT id,name FROM search_profiles WHERE user_id=? AND lower(name)=lower(?)",
      )
      .get(userId, name) as { id: string; name: string } | undefined;

  switch (action.type) {
    case "set_salary_floor":
      setPrefs("salary_min", action.amount);
      return { ok: true, summary: describeAction(action) };
    case "set_freshness": {
      const radar = {
        ...getUserSettings(db, userId).radar,
        freshnessDays: action.days,
      };
      const r = saveUserSettings(db, userId, { radar });
      return r.ok
        ? { ok: true, summary: describeAction(action), settings: r.settings }
        : { ok: false, error: r.error };
    }
    case "set_work_modes":
      setPrefs("work_arrangements", action.modes);
      return { ok: true, summary: describeAction(action) };
    case "add_target_title": {
      const titles = prefs.target_titles || [];
      if (titles.some((t) => t.toLowerCase() === action.title.toLowerCase()))
        return {
          ok: true,
          summary: `“${action.title}” is already a target title`,
        };
      setPrefs("target_titles", [...titles, action.title]);
      return { ok: true, summary: describeAction(action) };
    }
    case "remove_target_title": {
      const titles = prefs.target_titles || [];
      const next = titles.filter(
        (t) => t.toLowerCase() !== action.title.toLowerCase(),
      );
      if (next.length === titles.length)
        return {
          ok: false,
          error: `“${action.title}” isn't one of your target titles`,
        };
      setPrefs("target_titles", next);
      return { ok: true, summary: describeAction(action) };
    }
    case "pause_source":
    case "resume_source":
    case "set_source_frequency": {
      const seek = getSource(db, userId, "seek");
      if (!seek)
        return { ok: false, error: "SEEK isn't set up for this account" };
      const patch =
        action.type === "set_source_frequency"
          ? { frequency: action.frequency }
          : { enabled: action.type === "resume_source" };
      const r = updateSource(db, userId, seek.id, patch);
      return r.ok
        ? { ok: true, summary: describeAction(action) }
        : { ok: false, error: r.error };
    }
    case "pause_saved_search":
    case "resume_saved_search": {
      const found = search(action.name);
      if (!found)
        return {
          ok: false,
          error: `No saved search is called “${action.name}”`,
        };
      db.prepare(
        "UPDATE search_profiles SET active=?,updated_at=? WHERE id=? AND user_id=?",
      ).run(
        action.type === "resume_saved_search" ? 1 : 0,
        now,
        found.id,
        userId,
      );
      return {
        ok: true,
        summary: describeAction({ ...action, name: found.name }),
      };
    }
    case "set_theme":
    case "set_tone": {
      const r = saveUserSettings(
        db,
        userId,
        action.type === "set_theme"
          ? { theme: action.theme }
          : { tone: action.tone },
      );
      return r.ok
        ? { ok: true, summary: describeAction(action), settings: r.settings }
        : { ok: false, error: r.error };
    }
  }
}

/**
 * Understand common requests without AI, so the chat still works when no AI key
 * is configured: "raise my floor to $150k", "last 7 days", "remote only", "pause SEEK".
 */
export function parseCommand(text: string): AgentAction[] {
  const t = text.toLowerCase();
  const out: unknown[] = [];
  const amount = t.match(
    /\$\s?(\d{2,3})\s*k\b|\$\s?(\d{3}),?000\b|\b(\d{3})\s*k\b/,
  );
  if (amount && /(floor|minimum|min\b|at least|salary)/.test(t))
    out.push({
      type: "set_salary_floor",
      amount: Number(amount[1] || amount[2] || amount[3]) * 1000,
    });
  if (/no (salary )?floor|remove (my )?(salary )?floor/.test(t))
    out.push({ type: "set_salary_floor", amount: null });
  const days = t.match(/(?:last|past|within)\s+(\d+)\s*days?/);
  if (days) out.push({ type: "set_freshness", days: Number(days[1]) });
  else if (/(last|past) (24 hours|day)\b|today'?s? (roles|jobs)/.test(t))
    out.push({ type: "set_freshness", days: 1 });
  else if (/(last|past|this) week/.test(t))
    out.push({ type: "set_freshness", days: 7 });
  else if (/any age|any time|all dates/.test(t))
    out.push({ type: "set_freshness", days: null });
  const modes = MODES.filter((m) =>
    new RegExp(`\\b${m.toLowerCase().replace("-", "-?\\s?")}\\b`).test(t),
  );
  if (modes.length && /\bonly\b|just\b|show me/.test(t))
    out.push({ type: "set_work_modes", modes });
  if (
    /\b(pause|stop|turn off|disable)\b.*\bseek\b|\bseek\b.*\b(pause|off)\b/.test(
      t,
    )
  )
    out.push({ type: "pause_source", source: "seek" });
  else if (/\b(resume|restart|turn on|enable|unpause)\b.*\bseek\b/.test(t))
    out.push({ type: "resume_source", source: "seek" });
  const add = text.match(
    /add\s+["“]?([^"”]+?)["”]?\s+(?:as a |to (?:my )?)?(?:target )?titles?/i,
  );
  if (add) out.push({ type: "add_target_title", title: add[1] });
  if (
    /\b(direct|concise|blunt)\b.*\btone\b|\btone\b.*\b(direct|concise)\b/.test(
      t,
    )
  )
    out.push({ type: "set_tone", tone: "direct" });
  if (
    /\b(warm|encouraging|friendly)\b.*\btone\b|\btone\b.*\b(warm|encouraging)\b/.test(
      t,
    )
  )
    out.push({ type: "set_tone", tone: "warm" });
  return out.map(validateAction).filter((a): a is AgentAction => !!a);
}
