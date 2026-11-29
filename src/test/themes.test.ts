import { describe, expect, it } from "vitest";
import { THEMES, TOKEN_NAMES, contrastRatio, themeById } from "@/theme/themes";

const textPairs: Array<[string, string]> = [
  ["foreground", "background"], ["card-foreground", "card"], ["popover-foreground", "popover"],
  ["primary-foreground", "primary"], ["secondary-foreground", "secondary"],
  ["muted-foreground", "muted"], ["muted-foreground", "background"], ["muted-foreground", "card"],
  ["accent-foreground", "accent"], ["destructive-foreground", "destructive"],
  ["assistant-foreground", "assistant"], ["success-foreground", "success"],
  ["warning-foreground", "warning"], ["info-foreground", "info"],
  ["sidebar-foreground", "sidebar-background"], ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
];

describe("themes (G19)", () => {
  it("has exactly five themes with unique ids", () => {
    expect(THEMES.map((t) => t.id)).toEqual(["morning-linen", "midnight-studio", "botanical-calm", "sunset-editorial", "crisp-mono"]);
  });
  for (const theme of THEMES) {
    it(`${theme.name} defines every token`, () => {
      expect(Object.keys(theme.tokens).sort()).toEqual([...TOKEN_NAMES].sort());
      for (const value of Object.values(theme.tokens)) expect(value).toMatch(/^\d+(\.\d+)? \d+(\.\d+)?% \d+(\.\d+)?%$/);
    });
    it(`${theme.name} keeps text readable (WCAG 4.5:1)`, () => {
      const failures = textPairs
        .map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrastRatio(theme.tokens[fg as never], theme.tokens[bg as never]) }))
        .filter((r) => r.ratio < 4.5)
        .map((r) => `${r.pair}: ${r.ratio.toFixed(2)}`);
      expect(failures).toEqual([]);
    });
    it(`${theme.name} status colours stand out from the page (3:1)`, () => {
      for (const t of ["primary", "success", "warning", "info", "assistant"] as const)
        expect(contrastRatio(theme.tokens[t], theme.tokens.background)).toBeGreaterThanOrEqual(3);
    });
  }
  it("falls back to Midnight Studio for an unknown id", () => {
    expect(themeById("nope").id).toBe("midnight-studio");
  });
  it("computes known contrast values", () => {
    expect(contrastRatio("0 0% 0%", "0 0% 100%")).toBeCloseTo(21, 0);
    expect(contrastRatio("0 0% 50%", "0 0% 50%")).toBeCloseTo(1, 5);
  });
});
