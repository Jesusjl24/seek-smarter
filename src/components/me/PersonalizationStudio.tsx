import { Check, Loader2 } from "lucide-react";
import { useUserSettings } from "@/hooks/useUserSettings";
import { DENSITIES, THEMES, TONES, type ThemeDef } from "@/theme/themes";
import { cn } from "@/lib/utils";

const hsl = (v: string) => `hsl(${v})`;

/** A miniature of the app painted in the theme's own tokens, so the choice is visual. */
function ThemePreview({ theme }: { theme: ThemeDef }) {
  const t = theme.tokens;
  return (
    <div aria-hidden="true" className="flex h-24 overflow-hidden" style={{ background: hsl(t.background), borderRadius: theme.radius }}>
      <div className="w-1/4 space-y-1.5 p-2" style={{ background: hsl(t["sidebar-background"]) }}>
        <div className="h-2 w-3/4 rounded-full" style={{ background: hsl(t["sidebar-primary"]) }} />
        <div className="h-1.5 w-full rounded-full opacity-60" style={{ background: hsl(t["sidebar-foreground"]) }} />
        <div className="h-1.5 w-2/3 rounded-full opacity-40" style={{ background: hsl(t["sidebar-foreground"]) }} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <div className="text-[11px] font-semibold leading-none" style={{ color: hsl(t.foreground), fontFamily: theme.headingFont }}>
          Good morning
        </div>
        <div className="flex flex-1 gap-1.5">
          <div className="flex flex-1 items-center gap-1.5 p-1.5" style={{ background: hsl(t.card), border: `1px solid ${hsl(t.border)}`, borderRadius: `calc(${theme.radius} * 0.6)` }}>
            <div className="h-5 w-5 rounded-full" style={{ border: `3px solid ${hsl(t.primary)}` }} />
            <div className="flex-1 space-y-1">
              <div className="h-1.5 w-full rounded-full" style={{ background: hsl(t.foreground), opacity: 0.7 }} />
              <div className="h-1.5 w-2/3 rounded-full" style={{ background: hsl(t["muted-foreground"]) }} />
            </div>
          </div>
          <div className="w-1/3 p-1.5" style={{ background: hsl(t.card), border: `1px solid ${hsl(t.border)}`, borderRadius: `calc(${theme.radius} * 0.6)` }}>
            <div className="mt-2 h-1.5 rounded-full" style={{ background: hsl(t.info) }} />
            <div className="mt-1 h-1.5 w-2/3 rounded-full" style={{ background: hsl(t.warning) }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PersonalizationStudio() {
  const { settings, update, saving, error } = useUserSettings();

  return (
    <section aria-labelledby="studio-h" className="space-y-6 rounded-xl border bg-card p-5 sm:p-6" data-testid="personalization-studio">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="studio-h" className="text-xl font-semibold">Personalization</h2>
          <p className="text-sm text-muted-foreground">Make Seek Smarter look and sound the way you like. Changes apply instantly.</p>
        </div>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
          {saving ? (<><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving…</>) : error ? <span className="text-destructive">{error}</span> : "Saved to your account"}
        </span>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-semibold">Theme</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {THEMES.map((theme) => {
            const on = settings.theme === theme.id;
            return (
              <label
                key={theme.id}
                className={cn(
                  "group relative cursor-pointer rounded-xl border-2 bg-background p-2 transition-all hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-ring",
                  on ? "border-primary shadow-md" : "border-border hover:border-muted-foreground/40",
                )}
              >
                <input type="radio" name="theme" value={theme.id} checked={on} onChange={() => update({ theme: theme.id })} className="sr-only" />
                <ThemePreview theme={theme} />
                <div className="flex items-start justify-between gap-2 px-1 pb-1 pt-2.5">
                  <div>
                    <div className="text-sm font-semibold">{theme.name}</div>
                    <div className="text-xs text-muted-foreground">{theme.description}</div>
                  </div>
                  {on && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-6 md:grid-cols-2">
        <fieldset>
          <legend className="mb-3 text-sm font-semibold">Density</legend>
          <div className="grid grid-cols-2 gap-2">
            {DENSITIES.map((d) => {
              const on = settings.density === d.id;
              return (
                <label key={d.id} className={cn("cursor-pointer rounded-lg border-2 p-3 transition-colors focus-within:ring-2 focus-within:ring-ring", on ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/40")}>
                  <input type="radio" name="density" value={d.id} checked={on} onChange={() => update({ density: d.id })} className="sr-only" />
                  <div className={cn("mb-2 flex flex-col", d.id === "airy" ? "gap-1.5" : "gap-0.5")} aria-hidden="true">
                    {[0, 1, 2].map((i) => <div key={i} className="h-1.5 rounded-full bg-muted-foreground/40" />)}
                  </div>
                  <div className="text-sm font-semibold">{d.name}</div>
                  <div className="text-xs text-muted-foreground">{d.description}</div>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold">Assistant tone</legend>
          <div className="grid gap-2">
            {TONES.map((tone) => {
              const on = settings.tone === tone.id;
              return (
                <label key={tone.id} className={cn("cursor-pointer rounded-lg border-2 p-3 transition-colors focus-within:ring-2 focus-within:ring-ring", on ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/40")}>
                  <input type="radio" name="tone" value={tone.id} checked={on} onChange={() => update({ tone: tone.id })} className="sr-only" />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{tone.name}</span>
                    <span className="text-xs text-muted-foreground">{tone.description}</span>
                  </div>
                  <p className="mt-1.5 text-sm italic text-muted-foreground">“{tone.sample}”</p>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Used for your briefing now, and for insights and chat as they arrive.</p>
        </fieldset>
      </div>
    </section>
  );
}
