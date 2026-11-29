import { useState, type KeyboardEvent } from "react";
import { ChevronDown, Loader2, Radar as RadarIcon, X } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FRESHNESS_OPTIONS, WEIGHT_LABELS, WORK_MODES, money, radarSummary, type RadarSettings, type RadarWeights, type HiddenReason } from "@/lib/radar";

const reasonText: Record<HiddenReason, string> = { salary: "salary", freshness: "too old", title: "title", mode: "work mode" };

export function RadarBar({
  radar,
  onChange,
  shown,
  total,
  hidden,
  saving,
  defaultOpen = false,
}: {
  radar: RadarSettings;
  onChange: (next: RadarSettings) => void;
  shown: number;
  total: number;
  hidden: Record<HiddenReason, number>;
  saving: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [titleDraft, setTitleDraft] = useState("");
  const set = (patch: Partial<RadarSettings>) => onChange({ ...radar, ...patch });
  const setWeight = (key: keyof RadarWeights, value: number) => set({ weights: { ...radar.weights, [key]: value } });
  const weightTotal = Object.values(radar.weights).reduce((a, b) => a + b, 0) || 1;
  const addTitle = () => {
    const t = titleDraft.trim();
    if (t && !radar.titles.some((x) => x.toLowerCase() === t.toLowerCase())) set({ titles: [...radar.titles, t] });
    setTitleDraft("");
  };
  const onTitleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); addTitle(); }
  };
  const hiddenParts = (Object.entries(hidden) as Array<[HiddenReason, number]>).filter(([, n]) => n).map(([k, n]) => `${n} by ${reasonText[k]}`);

  return (
    <section aria-label="Tune your radar" className="rounded-2xl border bg-card" data-testid="radar">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="radar-panel"
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-muted/40 sm:px-5"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <RadarIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Tune your radar</span>
          <span className="block truncate text-sm text-muted-foreground">{radarSummary(radar)}</span>
        </span>
        <span className="hidden text-sm text-muted-foreground sm:block">
          Showing <strong className="text-foreground">{shown}</strong> of {total}
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <div id="radar-panel" className="grid gap-6 border-t px-4 py-5 animate-in fade-in-0 slide-in-from-top-1 sm:px-5 lg:grid-cols-2">
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <label htmlFor="radar-salary" className="text-sm font-semibold">Minimum salary</label>
                <span className="font-heading text-lg font-bold">{radar.salaryMin ? money(radar.salaryMin) : "None"}</span>
              </div>
              <Slider id="radar-salary" aria-label="Minimum salary" min={0} max={250000} step={5000} value={[radar.salaryMin ?? 0]} onValueChange={([v]) => set({ salaryMin: v || null })} />
              <div className="mt-3 flex items-center justify-between gap-3">
                <label htmlFor="radar-unlisted" className="text-sm">Include roles with no salary listed</label>
                <Switch id="radar-unlisted" checked={radar.includeUnlisted} onCheckedChange={(v) => set({ includeUnlisted: v })} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Your floor is also used to filter your next search.</p>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Posted within</legend>
              <div className="flex flex-wrap gap-1.5">
                {FRESHNESS_OPTIONS.map((f) => {
                  const on = radar.freshnessDays === f.days;
                  return (
                    <Button key={f.label} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => set({ freshnessDays: f.days })} className="min-h-9 rounded-full">
                      {f.label}
                    </Button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Work modes</legend>
              <div className="flex flex-wrap gap-1.5">
                {WORK_MODES.map((m) => {
                  const on = radar.workModes.includes(m);
                  return (
                    <Button key={m} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="min-h-9 rounded-full"
                      onClick={() => set({ workModes: on ? radar.workModes.filter((x) => x !== m) : [...radar.workModes, m] })}>
                      {m}
                    </Button>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">None selected shows every mode. Listings that don't say are always shown.</p>
            </fieldset>

            <div>
              <label htmlFor="radar-title" className="mb-2 block text-sm font-semibold">Target titles</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {radar.titles.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3 pr-1 text-sm">
                    {t}
                    <button type="button" aria-label={`Remove ${t}`} onClick={() => set({ titles: radar.titles.filter((x) => x !== t) })} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-muted">
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
                {!radar.titles.length && <span className="text-sm text-muted-foreground">All titles shown.</span>}
              </div>
              <div className="flex gap-2">
                <Input id="radar-title" placeholder="Add a title, e.g. Head of CRM" value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} onKeyDown={onTitleKey} />
                <Button type="button" variant="outline" onClick={addTitle} disabled={!titleDraft.trim()}>Add</Button>
              </div>
            </div>
          </div>

          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold">What matters most</legend>
            <p className="-mt-2 text-xs text-muted-foreground">Scores re-rank instantly from each role's existing grading. No new AI run needed.</p>
            {(Object.keys(WEIGHT_LABELS) as Array<keyof RadarWeights>).map((key) => {
              const pct = Math.round((radar.weights[key] / weightTotal) * 100);
              return (
                <div key={key}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label htmlFor={`w-${key}`} className="text-sm font-medium">{WEIGHT_LABELS[key].name}</label>
                    <span className="text-sm tabular-nums text-muted-foreground">{pct}%</span>
                  </div>
                  <Slider id={`w-${key}`} aria-label={WEIGHT_LABELS[key].name} min={0} max={100} step={5} value={[radar.weights[key]]} onValueChange={([v]) => setWeight(key, v)} />
                  <p className="mt-1 text-xs text-muted-foreground">{WEIGHT_LABELS[key].hint}</p>
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground" aria-live="polite">
              <span>{hiddenParts.length ? `Hidden: ${hiddenParts.join(", ")}` : "Nothing hidden by your filters."}</span>
              <span className="flex items-center gap-1">{saving ? (<><Loader2 className="h-3 w-3 animate-spin" />Saving</>) : "Saved"}</span>
            </div>
          </fieldset>
        </div>
      )}
    </section>
  );
}
