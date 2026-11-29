/**
 * The five Seek Smarter themes. Each theme is a complete set of the CSS
 * variables the app already uses (shadcn tokens plus our status and sidebar
 * tokens), in "H S% L%" form, so every existing component picks it up.
 */
export type ThemeId = "morning-linen" | "midnight-studio" | "botanical-calm" | "sunset-editorial" | "crisp-mono";
export type Density = "airy" | "compact";
export type Tone = "warm" | "direct";

export const TOKEN_NAMES = [
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
  "primary", "primary-foreground", "secondary", "secondary-foreground", "muted", "muted-foreground",
  "accent", "accent-foreground", "destructive", "destructive-foreground", "border", "input", "ring",
  "assistant", "assistant-foreground", "assistant-soft",
  "success", "success-foreground", "success-soft",
  "warning", "warning-foreground", "warning-soft",
  "info", "info-foreground", "info-soft",
  "sidebar-background", "sidebar-foreground", "sidebar-primary", "sidebar-primary-foreground",
  "sidebar-accent", "sidebar-accent-foreground", "sidebar-border", "sidebar-ring",
] as const;
export type TokenName = (typeof TOKEN_NAMES)[number];

export interface ThemeDef {
  id: ThemeId;
  name: string;
  description: string;
  mode: "light" | "dark";
  radius: string;
  /** CSS font-family stack for headings; body text stays Inter. */
  headingFont: string;
  tokens: Record<TokenName, string>;
}

export const THEMES: ThemeDef[] = [
  {
    id: "morning-linen",
    name: "Morning Linen",
    description: "Warm paper tones and a serif headline. Calm and familiar.",
    mode: "light",
    radius: "0.75rem",
    headingFont: "'Fraunces', Georgia, serif",
    tokens: {
      background: "37 50% 96%", foreground: "33 16% 10%",
      card: "0 0% 100%", "card-foreground": "33 16% 10%",
      popover: "0 0% 100%", "popover-foreground": "33 16% 10%",
      primary: "18 62% 40%", "primary-foreground": "0 0% 100%",
      secondary: "37 38% 91%", "secondary-foreground": "33 16% 10%",
      muted: "37 38% 91%", "muted-foreground": "28 10% 36%",
      accent: "37 42% 89%", "accent-foreground": "33 16% 10%",
      destructive: "0 65% 44%", "destructive-foreground": "0 0% 100%",
      border: "35 25% 84%", input: "35 25% 80%", ring: "18 62% 40%",
      assistant: "187 55% 27%", "assistant-foreground": "0 0% 100%", "assistant-soft": "187 40% 92%",
      success: "152 50% 27%", "success-foreground": "0 0% 100%", "success-soft": "152 40% 92%",
      warning: "33 85% 32%", "warning-foreground": "0 0% 100%", "warning-soft": "38 80% 92%",
      info: "215 55% 37%", "info-foreground": "0 0% 100%", "info-soft": "215 60% 94%",
      "sidebar-background": "36 40% 93%", "sidebar-foreground": "30 12% 22%",
      "sidebar-primary": "18 62% 40%", "sidebar-primary-foreground": "0 0% 100%",
      "sidebar-accent": "36 35% 87%", "sidebar-accent-foreground": "33 16% 10%",
      "sidebar-border": "35 25% 84%", "sidebar-ring": "18 62% 40%",
    },
  },
  {
    id: "midnight-studio",
    name: "Midnight Studio",
    description: "Deep ink with a mint accent. Focused, low glare.",
    mode: "dark",
    radius: "0.875rem",
    headingFont: "'Space Grotesk', Inter, system-ui, sans-serif",
    tokens: {
      background: "216 29% 5%", foreground: "210 45% 94%",
      card: "213 31% 10%", "card-foreground": "210 45% 94%",
      popover: "213 31% 10%", "popover-foreground": "210 45% 94%",
      primary: "156 72% 67%", "primary-foreground": "156 69% 7%",
      secondary: "213 29% 14%", "secondary-foreground": "210 45% 94%",
      muted: "213 29% 14%", "muted-foreground": "212 18% 68%",
      accent: "213 29% 16%", "accent-foreground": "210 45% 94%",
      destructive: "0 65% 46%", "destructive-foreground": "0 0% 100%",
      border: "213 31% 20%", input: "213 31% 22%", ring: "156 72% 67%",
      assistant: "156 72% 67%", "assistant-foreground": "156 69% 7%", "assistant-soft": "160 40% 14%",
      success: "152 60% 60%", "success-foreground": "152 60% 8%", "success-soft": "152 35% 14%",
      warning: "35 95% 70%", "warning-foreground": "35 80% 10%", "warning-soft": "35 45% 15%",
      info: "212 100% 74%", "info-foreground": "212 70% 10%", "info-soft": "212 40% 16%",
      "sidebar-background": "214 30% 8%", "sidebar-foreground": "212 18% 74%",
      "sidebar-primary": "156 72% 67%", "sidebar-primary-foreground": "156 69% 7%",
      "sidebar-accent": "213 29% 14%", "sidebar-accent-foreground": "210 45% 94%",
      "sidebar-border": "214 30% 15%", "sidebar-ring": "156 72% 67%",
    },
  },
  {
    id: "botanical-calm",
    name: "Botanical Calm",
    description: "Soft sage and deep green. Gentle on a long day.",
    mode: "light",
    radius: "1rem",
    headingFont: "Inter, system-ui, sans-serif",
    tokens: {
      background: "100 25% 96%", foreground: "143 22% 12%",
      card: "0 0% 100%", "card-foreground": "143 22% 12%",
      popover: "0 0% 100%", "popover-foreground": "143 22% 12%",
      primary: "151 39% 28%", "primary-foreground": "0 0% 100%",
      secondary: "110 20% 90%", "secondary-foreground": "143 22% 12%",
      muted: "110 20% 90%", "muted-foreground": "140 10% 32%",
      accent: "110 22% 87%", "accent-foreground": "143 22% 12%",
      destructive: "0 65% 44%", "destructive-foreground": "0 0% 100%",
      border: "110 15% 83%", input: "110 15% 78%", ring: "151 39% 28%",
      assistant: "187 50% 26%", "assistant-foreground": "0 0% 100%", "assistant-soft": "170 35% 91%",
      success: "145 50% 26%", "success-foreground": "0 0% 100%", "success-soft": "145 40% 91%",
      warning: "33 85% 32%", "warning-foreground": "0 0% 100%", "warning-soft": "40 70% 91%",
      info: "210 50% 36%", "info-foreground": "0 0% 100%", "info-soft": "210 50% 94%",
      "sidebar-background": "105 22% 92%", "sidebar-foreground": "143 18% 20%",
      "sidebar-primary": "151 39% 28%", "sidebar-primary-foreground": "0 0% 100%",
      "sidebar-accent": "110 20% 86%", "sidebar-accent-foreground": "143 22% 12%",
      "sidebar-border": "110 15% 83%", "sidebar-ring": "151 39% 28%",
    },
  },
  {
    id: "sunset-editorial",
    name: "Sunset Editorial",
    description: "Dusky plum with a coral glow and magazine headlines.",
    mode: "dark",
    radius: "0.625rem",
    headingFont: "'Playfair Display', Georgia, serif",
    tokens: {
      background: "340 18% 8%", foreground: "20 52% 94%",
      card: "335 16% 12%", "card-foreground": "20 52% 94%",
      popover: "335 16% 12%", "popover-foreground": "20 52% 94%",
      primary: "17 100% 68%", "primary-foreground": "17 83% 9%",
      secondary: "335 15% 17%", "secondary-foreground": "20 52% 94%",
      muted: "335 15% 17%", "muted-foreground": "20 15% 72%",
      accent: "335 15% 19%", "accent-foreground": "20 52% 94%",
      destructive: "0 65% 48%", "destructive-foreground": "0 0% 100%",
      border: "335 14% 23%", input: "335 14% 25%", ring: "17 100% 68%",
      assistant: "280 60% 76%", "assistant-foreground": "280 50% 10%", "assistant-soft": "280 25% 17%",
      success: "150 50% 60%", "success-foreground": "150 60% 8%", "success-soft": "150 30% 15%",
      warning: "42 95% 65%", "warning-foreground": "42 80% 9%", "warning-soft": "42 40% 15%",
      info: "260 70% 78%", "info-foreground": "260 50% 10%", "info-soft": "260 30% 18%",
      "sidebar-background": "340 18% 6%", "sidebar-foreground": "20 22% 80%",
      "sidebar-primary": "17 100% 68%", "sidebar-primary-foreground": "17 83% 9%",
      "sidebar-accent": "335 15% 15%", "sidebar-accent-foreground": "20 52% 94%",
      "sidebar-border": "335 14% 16%", "sidebar-ring": "17 100% 68%",
    },
  },
  {
    id: "crisp-mono",
    name: "Crisp Mono",
    description: "High-contrast black and white with one blue accent.",
    mode: "light",
    radius: "0.25rem",
    headingFont: "'IBM Plex Mono', ui-monospace, monospace",
    tokens: {
      background: "0 0% 100%", foreground: "0 0% 7%",
      card: "0 0% 100%", "card-foreground": "0 0% 7%",
      popover: "0 0% 100%", "popover-foreground": "0 0% 7%",
      primary: "0 0% 9%", "primary-foreground": "0 0% 100%",
      secondary: "0 0% 95%", "secondary-foreground": "0 0% 9%",
      muted: "0 0% 95%", "muted-foreground": "0 0% 36%",
      accent: "0 0% 93%", "accent-foreground": "0 0% 9%",
      destructive: "0 70% 42%", "destructive-foreground": "0 0% 100%",
      border: "0 0% 85%", input: "0 0% 78%", ring: "221 83% 45%",
      assistant: "221 83% 45%", "assistant-foreground": "0 0% 100%", "assistant-soft": "221 80% 95%",
      success: "150 60% 26%", "success-foreground": "0 0% 100%", "success-soft": "150 50% 94%",
      warning: "30 90% 32%", "warning-foreground": "0 0% 100%", "warning-soft": "38 90% 93%",
      info: "221 83% 45%", "info-foreground": "0 0% 100%", "info-soft": "221 80% 95%",
      "sidebar-background": "0 0% 98%", "sidebar-foreground": "0 0% 18%",
      "sidebar-primary": "0 0% 9%", "sidebar-primary-foreground": "0 0% 100%",
      "sidebar-accent": "0 0% 93%", "sidebar-accent-foreground": "0 0% 9%",
      "sidebar-border": "0 0% 88%", "sidebar-ring": "221 83% 45%",
    },
  },
];

export const DEFAULT_THEME: ThemeId = "midnight-studio";
export const themeById = (id: string): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;

export const DENSITIES: Array<{ id: Density; name: string; description: string }> = [
  { id: "airy", name: "Airy", description: "More breathing room. Easier to scan." },
  { id: "compact", name: "Compact", description: "Fits more on screen." },
];

export const TONES: Array<{ id: Tone; name: string; description: string; sample: string }> = [
  {
    id: "warm",
    name: "Warm & Encouraging",
    description: "Supportive, acknowledges progress.",
    sample: "Nice work this week. Two strong roles came in overnight, and one already has a draft ready for you.",
  },
  {
    id: "direct",
    name: "Direct & Concise",
    description: "Just the point, no padding.",
    sample: "2 A-grade roles overnight. 1 draft ready to review.",
  },
];

/** Relative luminance contrast between two "H S% L%" colours (WCAG formula). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hsl: string) => {
    const [h, s, l] = hsl.split(/\s+/).map((v) => parseFloat(v));
    const S = s / 100, L = l / 100;
    const k = (n: number) => (n + h / 30) % 12;
    const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
