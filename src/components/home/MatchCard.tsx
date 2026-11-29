import { Link } from "react-router-dom";
import { MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SeekLink } from "@/components/jobs/SeekLink";
import { ScoreRing } from "./ScoreRing";
import { gradeFor, postedAgeDays, workModeOf } from "@/lib/radar";
import type { HomeMatch } from "@/lib/api/home";
import { cn } from "@/lib/utils";

const FACTORS: Array<{ label: string; keys: string[] }> = [
  { label: "Role", keys: ["role_fit", "skills"] },
  { label: "Seniority", keys: ["seniority"] },
  { label: "Salary", keys: ["salary"] },
  { label: "Location", keys: ["location"] },
];

function factorScores(job: HomeMatch) {
  const c = job.criteria || {};
  return FACTORS.map((f) => {
    const vals = f.keys.map((k) => c[k]?.score).filter((v): v is number => typeof v === "number");
    return { label: f.label, score: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null };
  });
}

function ageLabel(job: HomeMatch) {
  const days = postedAgeDays(job);
  if (days === null) return null;
  if (days < 1) return "Posted today";
  if (days < 2) return "Posted yesterday";
  return `Posted ${Math.floor(days)} days ago`;
}

export function MatchCard({
  job,
  score,
  hasResume,
  onShortlist,
  onPass,
  busy,
  policy,
}: {
  job: HomeMatch;
  score: number | null;
  hasResume: boolean;
  onShortlist: () => void;
  onPass: () => void;
  busy: boolean;
  policy: { strong: number; review: number };
}) {
  const grade = gradeFor(score, policy.strong, policy.review);
  const mode = workModeOf(job);
  const factors = factorScores(job);
  const shortlisted = job.pipeline_status === "shortlist";
  return (
    <article className="group flex flex-col gap-4 rounded-2xl border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-muted-foreground/30 hover:shadow-lg sm:p-5 animate-in fade-in-0 slide-in-from-bottom-2" data-testid="match-card">
      <div className="flex items-start gap-4">
        <ScoreRing score={score} size={68} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold leading-snug">{job.title}</h3>
            {grade && <Badge className={cn("shrink-0", grade === "A" ? "bg-primary text-primary-foreground" : grade === "B" ? "bg-info text-info-foreground" : "bg-muted text-muted-foreground")}>{grade}</Badge>}
            {job.is_new && <Badge variant="outline" className="border-warning text-warning">New</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            {job.company}
            {job.salary_range ? <> · <span className="font-medium text-foreground">{job.salary_range}</span></> : " · Salary not listed"}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden="true" />{job.location || "Location not listed"}</span>
            {mode && <span>· {mode}</span>}
            {ageLabel(job) && <span>· {ageLabel(job)}</span>}
          </p>
        </div>
      </div>

      {score === null ? (
        <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
          {hasResume ? "Not graded yet. It will be graded on the next run." : "Passed your filters. Upload your resume and I'll grade it against your experience."}
        </p>
      ) : (
        <>
          {job.why_apply && <p className="text-sm leading-relaxed">{job.why_apply}</p>}
          <dl className="grid grid-cols-4 gap-2" aria-label="Fit by factor">
            {factors.map((f) => (
              <div key={f.label}>
                <dt className="text-[11px] text-muted-foreground">{f.label}</dt>
                <dd className="mt-1">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${f.score ?? 0}%` }} />
                  </div>
                  <span className="sr-only">{f.score ?? "No score"}</span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Button size="sm" variant={shortlisted ? "secondary" : "default"} onClick={onShortlist} disabled={busy || shortlisted} className="min-h-10">
          <Star className={cn("mr-1 h-4 w-4", shortlisted && "fill-current")} aria-hidden="true" />
          {shortlisted ? "Shortlisted" : "Shortlist"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onPass} disabled={busy} className="min-h-10 text-muted-foreground">Pass</Button>
        <span className="ml-auto flex items-center gap-3 text-sm">
          {score !== null && <Link to={`/run/jobs/${job.id}`} className="text-primary hover:underline">Why</Link>}
          <SeekLink job={job} />
        </span>
      </div>
    </article>
  );
}
