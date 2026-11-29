import { DEFAULT_THEME, themeById, type Density, type ThemeId, type Tone } from "./themes";

export interface UiSettings {
  theme: ThemeId;
  density: Density;
  tone: Tone;
  radar: Record<string, unknown>;
}

export const DEFAULT_UI_SETTINGS: UiSettings = { theme: DEFAULT_THEME, density: "airy", tone: "warm", radar: {} };
const STORAGE_KEY = "seek-smarter:ui-settings";

const readStored = (): UiSettings => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_SETTINGS };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_UI_SETTINGS };
  }
};

export function normalize(value: Partial<UiSettings> | null | undefined): UiSettings {
  const v = value || {};
  return {
    theme: themeById(String(v.theme ?? DEFAULT_THEME)).id,
    density: v.density === "compact" ? "compact" : "airy",
    tone: v.tone === "direct" ? "direct" : "warm",
    radar: v.radar && typeof v.radar === "object" && !Array.isArray(v.radar) ? v.radar : {},
  };
}

/** Write the theme's CSS variables, density, and heading font onto <html>. */
export function applyUiSettings(settings: UiSettings, root: HTMLElement = document.documentElement) {
  const theme = themeById(settings.theme);
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(`--${name}`, value);
  root.style.setProperty("--radius", theme.radius);
  root.style.setProperty("--font-heading", theme.headingFont);
  root.dataset.theme = theme.id;
  root.dataset.density = settings.density;
  root.classList.toggle("dark", theme.mode === "dark");
  root.style.colorScheme = theme.mode;
}

let current: UiSettings = typeof window === "undefined" ? { ...DEFAULT_UI_SETTINGS } : readStored();
const listeners = new Set<() => void>();

export const uiSettingsStore = {
  get: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Replace settings locally: apply at once and cache for the next page load. */
  set(next: Partial<UiSettings>) {
    current = normalize({ ...current, ...next });
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      /* private mode: settings still apply for this visit */
    }
    if (typeof document !== "undefined") applyUiSettings(current);
    listeners.forEach((l) => l());
  },
};

/** Called before React renders so the saved theme paints on the first frame. */
export function applyStoredUiSettings() {
  applyUiSettings(current);
}
