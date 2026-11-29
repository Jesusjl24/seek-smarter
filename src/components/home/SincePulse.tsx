import { formatDistanceToNowStrict } from "date-fns";
import { BellRing, Briefcase, Sparkles, Star, TrendingUp } from "lucide-react";
import type { HomeData } from "@/lib/api/home";

type Tile = { key: string; label: string; value: number; icon: typeof Star; accent: string };

/**
 * "Since your last check-in": what changed, as a strip of tiles. Zero tiles fade back.
 * Top and good matches are counted with the user's Radar weighting, so they agree with the cards.
 */
export function SincePulse({ data, top, good }: { data: HomeData; top: number; good: number }) {
  const p = data.pulse;
  const tiles: Tile[] = [
    { key: "new", label: "New roles", value: p.new_roles, icon: Briefcase, accent: "text-info" },
    { key: "top", label: "Top matches", value: top, icon: Star, accent: "text-primary" },
    { key: "good", label: "Good matches", value: good, icon: Sparkles, accent: "text-assistant" },
    { key: "moves", label: "Application moves", value: p.application_moves, icon: TrendingUp, accent: "text-success" },
    { key: "due", label: "Follow-ups due", value: p.follow_ups_due, icon: BellRing, accent: "text-warning" },
  ];
  const ago = formatDistanceToNowStrict(new Date(data.since), { addSuffix: true });
  const quiet = tiles.every((t) => t.value === 0);
  return (
    <section aria-labelledby="pulse-h" className="rounded-2xl border bg-card p-4 sm:p-5" data-testid="since-pulse">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pulse-h" className="text-lg font-semibold">Since your last check-in</h2>
        <span className="text-sm text-muted-foreground">{ago}</span>
      </div>
      {quiet ? (
        <p className="text-sm text-muted-foreground">It's been quiet. Nothing new since you last looked.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {tiles.map((t) => (
            <li key={t.key} className={`rounded-xl bg-muted/50 p-3 transition-opacity animate-in fade-in-0 slide-in-from-bottom-1 ${t.value ? "" : "opacity-50"}`}>
              <t.icon className={`mb-1.5 h-4 w-4 ${t.accent}`} aria-hidden="true" />
              <div className="font-heading text-2xl font-bold leading-none">{t.value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{t.label}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
