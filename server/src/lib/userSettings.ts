import type Database from "better-sqlite3";

export const THEMES = [
  "morning-linen",
  "midnight-studio",
  "botanical-calm",
  "sunset-editorial",
  "crisp-mono",
] as const;
export const DENSITIES = ["airy", "compact"] as const;
export const TONES = ["warm", "direct"] as const;

export type Theme = (typeof THEMES)[number];
export type Density = (typeof DENSITIES)[number];
export type Tone = (typeof TONES)[number];
export interface UserSettings {
  theme: Theme;
  density: Density;
  tone: Tone;
  radar: Record<string, unknown>;
  updated_at: string | null;
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: "midnight-studio",
  density: "airy",
  tone: "warm",
  radar: {},
  updated_at: null,
};

type Row = {
  theme: string;
  density: string;
  tone: string;
  radar_json: string;
  updated_at: string;
};

const parseRadar = (raw: string) => {
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

export function getUserSettings(
  db: Database.Database,
  userId: string,
): UserSettings {
  const row = db
    .prepare(
      "SELECT theme,density,tone,radar_json,updated_at FROM user_settings WHERE user_id=?",
    )
    .get(userId) as Row | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    theme: (THEMES as readonly string[]).includes(row.theme)
      ? (row.theme as Theme)
      : DEFAULT_SETTINGS.theme,
    density: (DENSITIES as readonly string[]).includes(row.density)
      ? (row.density as Density)
      : DEFAULT_SETTINGS.density,
    tone: (TONES as readonly string[]).includes(row.tone)
      ? (row.tone as Tone)
      : DEFAULT_SETTINGS.tone,
    radar: parseRadar(row.radar_json),
    updated_at: row.updated_at,
  };
}

/**
 * Validate and save a partial settings update. Unknown keys are ignored; an
 * unknown value for a known key is an error so the UI can report it.
 */
export function saveUserSettings(
  db: Database.Database,
  userId: string,
  patch: Record<string, unknown>,
): { ok: true; settings: UserSettings } | { ok: false; error: string } {
  const current = getUserSettings(db, userId);
  const next = { ...current };
  const pick = <T extends string>(
    key: "theme" | "density" | "tone",
    allowed: readonly T[],
  ) => {
    if (!(key in patch)) return null;
    if (!allowed.includes(patch[key] as T))
      return `${key} must be one of: ${allowed.join(", ")}`;
    (next as Record<string, unknown>)[key] = patch[key];
    return null;
  };
  const error =
    pick("theme", THEMES) || pick("density", DENSITIES) || pick("tone", TONES);
  if (error) return { ok: false, error };
  if ("radar" in patch) {
    const radar = patch.radar;
    if (!radar || typeof radar !== "object" || Array.isArray(radar))
      return { ok: false, error: "radar must be an object" };
    const json = JSON.stringify(radar);
    if (json.length > 8000) return { ok: false, error: "radar is too large" };
    next.radar = radar as Record<string, unknown>;
  }
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_settings(user_id,theme,density,tone,radar_json,updated_at) VALUES(?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET theme=excluded.theme,density=excluded.density,tone=excluded.tone,radar_json=excluded.radar_json,updated_at=excluded.updated_at`,
  ).run(
    userId,
    next.theme,
    next.density,
    next.tone,
    JSON.stringify(next.radar),
    now,
  );
  return { ok: true, settings: getUserSettings(db, userId) };
}

/** One line for AI prompts so every message the user reads matches their chosen tone. */
export function toneInstruction(tone: Tone): string {
  return tone === "direct"
    ? "Tone: direct and concise. Lead with the point, use short sentences, and skip encouragement."
    : "Tone: warm and encouraging. Be calm and supportive, acknowledge progress, and stay factual.";
}
