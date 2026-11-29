import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useLayoutContext } from "@/components/layout/MainLayout";
import { useUserSettings } from "@/hooks/useUserSettings";
import { isGuest } from "@/lib/guest";
import { fetchHome, type HomeData } from "@/lib/api/home";
import { updateJobStatus } from "@/lib/api/jobs";
import { sendJobFeedback } from "@/lib/api/briefings";
import { fetchPreferences, savePreferences } from "@/lib/api/preferences";
import { applyRadar, radarFromSaved, type RadarSettings } from "@/lib/radar";
import { SincePulse } from "@/components/home/SincePulse";
import { RadarBar } from "@/components/home/RadarBar";
import { MatchCard } from "@/components/home/MatchCard";
import { InsightsStrip } from "@/components/home/InsightsStrip";
import Briefing from "./Briefing";
import { greetingFor, headlineFor } from "@/lib/home";
import { WORKSPACE_CHANGED } from "@/lib/agents";

const SAVE_DELAY_MS = 700;

export default function Home() {
  const guest = isGuest();
  const { toast } = useToast();
  const { refreshCounts } = useLayoutContext();
  const { settings, update: updateUi } = useUserSettings();
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [radar, setRadar] = useState<RadarSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (guest) return;
    const load = () =>
      fetchHome()
        .then((home) => {
          setData(home);
          setRadar(radarFromSaved(home.preferences, home.radar));
        })
        .catch(() => setFailed(true));
    load();
    // The agent chat can change the floor, freshness, or sources: reload when it does.
    window.addEventListener(WORKSPACE_CHANGED, load);
    return () => window.removeEventListener(WORKSPACE_CHANGED, load);
  }, [guest]);

  const persistRadar = useCallback(
    (next: RadarSettings) => {
      clearTimeout(saveTimer.current);
      setSaving(true);
      saveTimer.current = setTimeout(async () => {
        try {
          await updateUi({ radar: { includeUnlisted: next.includeUnlisted, freshnessDays: next.freshnessDays, weights: next.weights } });
          const prefs = await fetchPreferences();
          await savePreferences({ ...prefs, salary_min: next.salaryMin, target_titles: next.titles, work_arrangements: next.workModes });
        } catch (e) {
          toast({ title: "Couldn't save your radar", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
        } finally {
          setSaving(false);
        }
      }, SAVE_DELAY_MS);
    },
    [toast, updateUi],
  );
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const onRadarChange = (next: RadarSettings) => {
    setRadar(next);
    persistRadar(next);
  };

  const result = useMemo(() => (data && radar ? applyRadar(data.matches, radar) : null), [data, radar]);

  if (guest) return <Briefing />;
  if (failed)
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-bold">Home couldn't load</h1>
        <p className="mt-2 text-muted-foreground">Your briefing is still available.</p>
        <Button asChild className="mt-4"><Link to="/briefing">Open the briefing</Link></Button>
      </div>
    );
  if (!data || !radar || !result)
    return (
      <div className="flex justify-center py-16" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading Home" />
      </div>
    );

  const now = new Date(data.now);
  const policy = { strong: data.preferences.policy_strong, review: data.preferences.policy_review };
  const strongCount = result.visible.filter((j) => (j.radarScore ?? 0) >= policy.strong).length;
  const week = data.search_started_at ? Math.floor((now.getTime() - new Date(data.search_started_at).getTime()) / (7 * 86400000)) + 1 : null;
  const ungraded = data.matches.filter((m) => m.match_score === null).length;
  const fresh = result.visible.filter((j) => j.is_new && j.radarScore !== null);
  const newTop = fresh.filter((j) => (j.radarScore ?? 0) >= policy.strong).length;
  const newGood = fresh.filter((j) => (j.radarScore ?? 0) >= policy.review && (j.radarScore ?? 0) < policy.strong).length;

  const act = async (id: string, kind: "shortlist" | "pass") => {
    setBusyId(id);
    try {
      if (kind === "shortlist") await updateJobStatus(id, "shortlist");
      else await sendJobFeedback(id, "not_for_me");
      setData((d) => d && { ...d, matches: kind === "pass" ? d.matches.filter((m) => m.id !== id) : d.matches.map((m) => (m.id === id ? { ...m, pipeline_status: "shortlist" } : m)) });
      refreshCounts?.();
      toast({ title: kind === "shortlist" ? "Added to your shortlist" : "Passed. I'll learn from that." });
    } catch (e) {
      toast({ title: "That didn't save", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <header className="space-y-1 animate-in fade-in-0 slide-in-from-bottom-2">
        <p className="text-sm font-medium text-muted-foreground">
          {new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" }).format(now)}
          {week ? ` · Week ${week} of your search` : ""}
          {data.last_run_at ? ` · Last search ${formatDistanceToNowStrict(new Date(data.last_run_at), { addSuffix: true })}` : ""}
        </p>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
          {greetingFor(new Date())}. {headlineFor(data, strongCount, settings.tone)}
        </h1>
      </header>

      {!data.has_resume && ungraded > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm" role="status">
          <span><strong>{ungraded} role{ungraded === 1 ? "" : "s"} passed your filters</strong> but can't be graded until your resume is uploaded. They're listed below so nothing is hidden.</span>
          <span className="text-muted-foreground">Use Upload resume in the sidebar.</span>
        </div>
      )}

      {!!data.paused_source_jobs && (
        <p className="rounded-2xl border bg-muted/40 p-3 text-sm text-muted-foreground" role="status">
          {data.paused_source_jobs} role{data.paused_source_jobs === 1 ? " is" : "s are"} hidden because {data.paused_source_jobs === 1 ? "its source is" : "their source is"} paused.{" "}
          <Link to="/settings" className="font-medium text-primary hover:underline">Manage sources</Link>
        </p>
      )}

      <SincePulse data={data} top={newTop} good={newGood} />

      <RadarBar radar={radar} onChange={onRadarChange} shown={result.visible.length} total={data.matches.length} hidden={result.hidden} saving={saving} />

      <section aria-labelledby="matches-h" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="matches-h" className="text-xl font-semibold">Your matches</h2>
          <span className="text-sm text-muted-foreground">Ranked by what matters to you</span>
        </div>
        {result.visible.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {result.visible.map((job) => (
              <MatchCard key={job.id} job={job} score={job.radarScore} hasResume={data.has_resume} policy={policy} busy={busyId === job.id} onShortlist={() => act(job.id, "shortlist")} onPass={() => act(job.id, "pass")} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {data.matches.length
              ? `Your radar is hiding all ${data.matches.length} roles. Loosen a filter above to see them.`
              : "No roles yet. Add a saved search in Career Profile, then use Run now."}
          </div>
        )}
      </section>

      <InsightsStrip />
    </div>
  );
}
