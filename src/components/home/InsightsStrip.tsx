import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Wallet, Wrench } from "lucide-react";
import { fetchInsights, type Insights } from "@/lib/api/insights";
import { discussTakeaway } from "@/lib/insights";

const k = (n: number | null) => (n === null ? "–" : `$${Math.round(n / 1000)}k`);

/** Two-card preview of Insights at the bottom of Home: a market number and the top takeaway. */
export function InsightsStrip() {
  const [data, setData] = useState<Insights | null>(null);
  useEffect(() => {
    fetchInsights().then(setData).catch(() => setData(null));
  }, []);
  if (!data || (!data.salary.enough && !data.takeaways.length)) return null;
  const takeaway = data.takeaways.find((t) => t.kind !== "salary") ?? data.takeaways[0];
  return (
    <section aria-labelledby="strip-h" className="space-y-3" data-testid="insights-strip">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="strip-h" className="text-xl font-semibold">Market pulse</h2>
        <Link to="/insights" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          All insights <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Link to="/insights" className="rounded-2xl border bg-card p-4 transition-colors hover:border-muted-foreground/30">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Wallet className="h-4 w-4 text-info" aria-hidden="true" />Median advertised salary
          </div>
          <div className="mt-2 font-heading text-2xl font-bold">{data.salary.enough ? k(data.salary.median) : "Gathering data"}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {data.salary.enough ? `Middle half ${k(data.salary.p25)}–${k(data.salary.p75)} · ${data.salary.n} ads` : `${data.salary.n} ads with a salary so far`}
          </div>
        </Link>
        {takeaway && (
          <div className="rounded-2xl border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Wrench className="h-4 w-4 text-assistant" aria-hidden="true" />Agent takeaway
            </div>
            <div className="mt-2 font-semibold">{takeaway.title}</div>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{takeaway.body}</p>
            <button type="button" onClick={() => discussTakeaway(takeaway)} className="mt-2 min-h-9 text-sm font-medium text-primary hover:underline">
              Discuss with Agent
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
