import { useCallback, useEffect, useState } from "react";
import { Loader2, Sparkles, TrendingDown, TrendingUp, Wallet, Wrench } from "lucide-react";
import { TakeawayCard } from "@/components/insights/TakeawayCard";
import { discussTakeaway } from "@/lib/insights";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { isGuest } from "@/lib/guest";
import { addBookmark, fetchBookmarks, fetchInsights, refreshTakeaways, removeBookmark, type Bookmark as BookmarkT, type Insights as InsightsT, type Takeaway } from "@/lib/api/insights";
import { cn } from "@/lib/utils";

const k = (n: number | null) => (n === null ? "–" : `$${Math.round(n / 1000)}k`);
const SCALE: [number, number] = [80000, 260000];
const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100))}%`;

export default function Insights() {
  const { toast } = useToast();
  const [category, setCategory] = useState("all");
  const [data, setData] = useState<InsightsT | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkT[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSource, setAiSource] = useState<"ai" | "script" | null>(null);

  const load = useCallback(async (cat: string) => {
    setData(null);
    setAiSource(null);
    try {
      setData(await fetchInsights(cat));
    } catch (e) {
      toast({ title: "Couldn't load insights", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    }
  }, [toast]);

  useEffect(() => { if (!isGuest()) load(category); }, [category, load]);
  useEffect(() => { if (!isGuest()) fetchBookmarks().then(setBookmarks).catch(() => setBookmarks([])); }, []);

  if (isGuest()) return <p className="py-12 text-center text-muted-foreground">Insights are built from your own saved roles. Sign in to see them.</p>;

  const savedKeys = new Set(bookmarks.map((b) => b.insight_key));
  const toggle = async (t: Takeaway) => {
    try {
      if (savedKeys.has(t.key)) {
        await removeBookmark(t.key);
        setBookmarks((b) => b.filter((x) => x.insight_key !== t.key));
      } else setBookmarks(await addBookmark(t, category));
    } catch (e) {
      toast({ title: "Couldn't update your saved insights", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    }
  };
  const rewrite = async () => {
    setAiBusy(true);
    try {
      const r = await refreshTakeaways(category);
      setData((d) => d && { ...d, takeaways: r.takeaways });
      setAiSource(r.source);
      if (r.source === "script") toast({ title: "AI isn't available right now", description: "Showing takeaways written from the numbers instead." });
    } catch (e) {
      toast({ title: "Couldn't refresh takeaways", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">Career insights</h1>
        <p className="text-muted-foreground">What your corner of the market looks like, from the SEEK roles Seek Smarter has collected for you.</p>
      </header>

      <div role="tablist" aria-label="Role category" className="flex flex-wrap gap-1.5">
        {(data?.categories ?? [{ key: "all", label: "All roles", count: 0 }]).map((c) => (
          <Button key={c.key} role="tab" aria-selected={category === c.key} size="sm" variant={category === c.key ? "default" : "outline"} className="min-h-9 rounded-full" onClick={() => setCategory(c.key)}>
            {c.label} <span className="ml-1 opacity-70">{c.count}</span>
          </Button>
        ))}
      </div>

      {!data ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading insights" /></div>
      ) : (
        <>
          <section aria-label="Market signals" className="grid gap-3 md:grid-cols-3">
            <SignalTile
              icon={Wallet}
              label="Median advertised salary"
              value={data.salary.enough ? k(data.salary.median) : "Not enough data"}
              detail={data.salary.enough ? `${data.salary.n} ads with pay${data.salary.trend_pct !== null ? ` · ${data.salary.trend_pct >= 0 ? "+" : ""}${data.salary.trend_pct}% vs last month` : ""}` : `Needs 3+ ads with a salary (have ${data.salary.n})`}
              tone={data.salary.enough && data.salary.floor && data.salary.median! >= data.salary.floor ? "good" : "neutral"}
            />
            <SignalTile
              icon={data.demand.change_pct !== null && data.demand.change_pct < 0 ? TrendingDown : TrendingUp}
              label="New roles this week"
              value={String(data.demand.last7)}
              detail={data.demand.change_pct !== null ? `${data.demand.change_pct >= 0 ? "+" : ""}${data.demand.change_pct}% vs last week (${data.demand.prev7})` : `${data.demand.prev7} last week`}
              tone={data.demand.change_pct !== null && data.demand.change_pct > 0 ? "good" : "neutral"}
            />
            <SignalTile
              icon={Wrench}
              label="Most requested skill"
              value={data.skills[0]?.name ?? "Not enough data"}
              detail={data.skills[0] ? `${data.skills[0].share}% of ads · ${data.skills[0].you_have ? "on your resume" : "not on your resume yet"}` : "Skills appear as more roles are collected"}
              tone={data.skills[0] ? (data.skills[0].you_have ? "good" : "warn") : "neutral"}
            />
          </section>

          <section aria-labelledby="takeaways-h" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="takeaways-h" className="text-xl font-semibold">Agent takeaways</h2>
              <div className="flex items-center gap-2">
                {aiSource === "ai" && <Badge variant="secondary">Written by AI from these numbers</Badge>}
                <Button size="sm" variant="outline" onClick={rewrite} disabled={aiBusy}>
                  {aiBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />}Rewrite with AI
                </Button>
              </div>
            </div>
            {data.takeaways.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {data.takeaways.map((t) => <TakeawayCard key={t.key} t={t} saved={savedKeys.has(t.key)} onToggle={() => toggle(t)} onDiscuss={() => discussTakeaway(t)} />)}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Not enough roles yet to say anything useful. Takeaways appear once a few searches have run.</p>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="band-h" className="rounded-2xl border bg-card p-5">
              <h2 id="band-h" className="text-lg font-semibold">Salary band</h2>
              <p className="mb-4 text-xs text-muted-foreground">Middle half of advertised pay ({data.salary.n} ads), against your floor and ideal band.</p>
              {data.salary.enough ? (
                <>
                  <div className="relative h-5 rounded-full bg-muted" role="img" aria-label={`Middle half ${k(data.salary.p25)} to ${k(data.salary.p75)}, median ${k(data.salary.median)}`}>
                    {data.salary.ideal && <div className="absolute inset-y-0 rounded-full bg-primary/15" style={{ left: pos(data.salary.ideal[0]), width: `calc(${pos(data.salary.ideal[1])} - ${pos(data.salary.ideal[0])})` }} />}
                    <div className="absolute inset-y-1 rounded-full bg-info transition-all duration-700" style={{ left: pos(data.salary.p25!), width: `calc(${pos(data.salary.p75!)} - ${pos(data.salary.p25!)})` }} />
                    <div className="absolute -inset-y-1 w-1 rounded bg-foreground" style={{ left: pos(data.salary.median!) }} />
                    {data.salary.floor && <div className="absolute -inset-y-1.5 w-0.5 bg-warning" style={{ left: pos(data.salary.floor) }} />}
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{k(SCALE[0])}</span><span>{k(SCALE[1])}</span></div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div><dt className="text-xs text-muted-foreground">Lower quarter</dt><dd className="font-semibold">{k(data.salary.p25)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Median</dt><dd className="font-semibold">{k(data.salary.median)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Upper quarter</dt><dd className="font-semibold">{k(data.salary.p75)}</dd></div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-info" />Middle half</span>
                    {data.salary.floor && <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-warning" />Your {k(data.salary.floor)} floor</span>}
                    {data.salary.ideal && <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-primary/30" />Your ideal band</span>}
                  </div>
                </>
              ) : <p className="text-sm text-muted-foreground">Needs at least 3 ads that list a salary.</p>}
            </section>

            <section aria-labelledby="demand-h" className="rounded-2xl border bg-card p-5">
              <h2 id="demand-h" className="text-lg font-semibold">Roles found per week</h2>
              <p className="mb-4 text-xs text-muted-foreground">Last 8 weeks, from your saved searches.</p>
              <div className="flex h-32 items-end gap-2" role="img" aria-label={`Weekly counts: ${data.demand.weekly.map((w) => w.count).join(", ")}`}>
                {data.demand.weekly.map((w, i) => {
                  const max = Math.max(1, ...data.demand.weekly.map((x) => x.count));
                  return (
                    <div key={w.week_start} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[11px] text-muted-foreground">{w.count || ""}</span>
                      <div className={cn("w-full rounded-t-md transition-all duration-700", i === data.demand.weekly.length - 1 ? "bg-primary" : "bg-info/60")} style={{ height: `${Math.max(4, (w.count / max) * 96)}px` }} />
                    </div>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="skills-h" className="rounded-2xl border bg-card p-5">
              <h2 id="skills-h" className="text-lg font-semibold">Skills your market asks for</h2>
              <p className="mb-4 text-xs text-muted-foreground">Share of these {data.sample.jobs} roles that mention each skill.</p>
              {data.skills.length ? (
                <ul className="space-y-3">
                  {data.skills.map((s) => (
                    <li key={s.name}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span>{s.name}</span>
                        <span className={cn("text-xs font-medium", s.you_have ? "text-success" : "text-warning")}>{s.share}% · {s.you_have ? "you have it" : "gap"}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-all duration-700", s.you_have ? "bg-success" : "bg-warning")} style={{ width: `${s.share}%` }} /></div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No skills spotted yet.</p>}
            </section>

            <section aria-labelledby="emp-h" className="rounded-2xl border bg-card p-5">
              <h2 id="emp-h" className="text-lg font-semibold">Who's hiring repeatedly</h2>
              <p className="mb-4 text-xs text-muted-foreground">Employers with 2 or more roles like yours.</p>
              {data.employers.length ? (
                <ul className="divide-y">
                  {data.employers.map((e) => <li key={e.name} className="flex justify-between py-2 text-sm"><span>{e.name}</span><span className="text-muted-foreground">{e.count} roles</span></li>)}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No repeat hirers yet.</p>}
            </section>
          </div>

          {!!bookmarks.length && (
            <section aria-labelledby="saved-h" className="space-y-3">
              <h2 id="saved-h" className="text-xl font-semibold">Saved insights</h2>
              <div className="grid gap-3 md:grid-cols-2">
                {bookmarks.map((b) => {
                  const t: Takeaway = { key: b.insight_key, title: b.title, body: b.body, kind: b.kind ?? "salary" };
                  return <TakeawayCard key={b.id} t={t} saved onToggle={() => toggle(t)} onDiscuss={() => discussTakeaway(t)} />;
                })}
              </div>
            </section>
          )}
          <p className="text-xs text-muted-foreground">Based on {data.sample.jobs} roles collected in the last {data.sample.days} days ({data.sample.with_salary} listed a salary). SEEK only, and only what Seek Smarter has seen.</p>
        </>
      )}
    </div>
  );
}

function SignalTile({ icon: Icon, label, value, detail, tone }: { icon: typeof Wallet; label: string; value: string; detail: string; tone: "good" | "warn" | "neutral" }) {
  return (
    <div className="rounded-2xl border bg-card p-4" data-testid="signal-tile">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className={cn("h-4 w-4", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-info")} aria-hidden="true" />{label}
      </div>
      <div className="mt-2 font-heading text-2xl font-bold leading-tight">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}
