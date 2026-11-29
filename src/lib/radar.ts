/**
 * The Radar: live filters and priority weights applied in the browser to jobs
 * already collected and graded. Nothing here calls the AI or the scraper.
 */

export type WorkMode = "Remote" | "Hybrid" | "On-site";
export const WORK_MODES: WorkMode[] = ["Remote", "Hybrid", "On-site"];

export interface RadarWeights {
  role: number;
  seniority: number;
  salary: number;
  location: number;
}

export interface RadarSettings {
  salaryMin: number | null;
  includeUnlisted: boolean;
  titles: string[];
  freshnessDays: number | null; // null = any age
  workModes: WorkMode[]; // empty = any mode
  weights: RadarWeights;
}

export const DEFAULT_WEIGHTS: RadarWeights = { role: 40, seniority: 20, salary: 25, location: 15 };

export const FRESHNESS_OPTIONS: Array<{ days: number | null; label: string }> = [
  { days: 1, label: "24 hours" },
  { days: 3, label: "3 days" },
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
  { days: null, label: "Any time" },
];

export const WEIGHT_LABELS: Record<keyof RadarWeights, { name: string; hint: string }> = {
  role: { name: "Role & skills fit", hint: "How closely the work matches what you want and can do" },
  seniority: { name: "Seniority", hint: "Senior or lead scope" },
  salary: { name: "Salary", hint: "Pay against your floor and ideal band" },
  location: { name: "Location & work mode", hint: "Where and how you'd work" },
};

export interface RadarJob {
  id: string;
  title: string;
  location?: string | null;
  work_arrangement?: string | null;
  salary_range?: string | null;
  date_posted?: string | null;
  date_scraped?: string | null;
  match_score?: number | null;
  criteria?: Record<string, { score: number | null } | undefined> | null;
}

/** Build radar settings from saved preferences plus saved radar extras. */
export function radarFromSaved(
  prefs: { salary_min?: number | null; target_titles?: string[]; work_arrangements?: string[] },
  saved: Record<string, unknown> = {},
): RadarSettings {
  const w = (saved.weights || {}) as Partial<RadarWeights>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(100, v) : d);
  return {
    salaryMin: prefs.salary_min ?? null,
    includeUnlisted: saved.includeUnlisted !== false,
    titles: Array.isArray(prefs.target_titles) ? prefs.target_titles : [],
    freshnessDays: saved.freshnessDays === null ? null : typeof saved.freshnessDays === "number" ? saved.freshnessDays : 30,
    workModes: (Array.isArray(prefs.work_arrangements) ? prefs.work_arrangements : []).filter((m): m is WorkMode => (WORK_MODES as string[]).includes(m)),
    weights: { role: num(w.role, DEFAULT_WEIGHTS.role), seniority: num(w.seniority, DEFAULT_WEIGHTS.seniority), salary: num(w.salary, DEFAULT_WEIGHTS.salary), location: num(w.location, DEFAULT_WEIGHTS.location) },
  };
}

/** Lowest and highest dollar amounts in a salary string, in dollars. Hourly or daily rates are ignored. */
export function parseSalary(raw?: string | null): { low: number; high: number } | null {
  if (!raw) return null;
  const text = raw.toLowerCase().replace(/,/g, "");
  if (/per hour|p\/h|\/hr|hourly|per day|daily rate|p\/d/.test(text)) return null;
  const values = [...text.matchAll(/\$?\s*(\d+(?:\.\d+)?)\s*(k\b)?/g)]
    .map((m) => Number(m[1]) * (m[2] ? 1000 : 1))
    .filter((n) => Number.isFinite(n) && n >= 1000);
  if (!values.length) return null;
  return { low: Math.min(...values), high: Math.max(...values) };
}

/**
 * Age in days of a listing. SEEK gives relative text ("3d ago", "Just posted"),
 * so it is read relative to when we scraped it. Unknown: fall back to scrape age.
 */
export function postedAgeDays(job: Pick<RadarJob, "date_posted" | "date_scraped">, now = new Date()): number | null {
  const scraped = job.date_scraped ? new Date(job.date_scraped) : null;
  const sinceScrape = scraped && !Number.isNaN(scraped.getTime()) ? Math.max(0, (now.getTime() - scraped.getTime()) / 86400000) : null;
  const text = String(job.date_posted || "").trim().toLowerCase();
  if (!text) return sinceScrape;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const d = new Date(text);
    if (!Number.isNaN(d.getTime())) return Math.max(0, (now.getTime() - d.getTime()) / 86400000);
  }
  let atScrape: number | null = null;
  if (/just posted|today|\d+\s*(m|min|minute|h|hr|hour)s?\s*ago/.test(text)) atScrape = 0;
  else if (/yesterday/.test(text)) atScrape = 1;
  else {
    const d = text.match(/(\d+)\s*(d|day)s?\+?\s*ago/);
    if (d) atScrape = Number(d[1]);
  }
  if (atScrape === null) return sinceScrape;
  return atScrape + (sinceScrape ?? 0);
}

export function workModeOf(job: Pick<RadarJob, "work_arrangement" | "location">): WorkMode | null {
  const text = `${job.work_arrangement || ""} ${job.location || ""}`.toLowerCase();
  if (/remote|work from home|wfh/.test(text)) return "Remote";
  if (/hybrid|flexible/.test(text)) return "Hybrid";
  if (/on-?site|in office|office based/.test(text)) return "On-site";
  return null;
}

const GENERIC = new Set(["manager", "lead", "head", "senior", "snr", "of", "the", "and", "director", "officer", "specialist", "principal", "&", "-", "/"]);
/** The distinctive words of a target title: "Head of CRM" → ["crm"]. */
export function titleKeywords(title: string): string[] {
  const words = title.toLowerCase().split(/[^a-z0-9+]+/).filter((w) => w && !GENERIC.has(w));
  return words.length ? words : title.toLowerCase().split(/\s+/).filter(Boolean);
}
export function titleMatches(jobTitle: string, targets: string[]): boolean {
  if (!targets.length) return true;
  const t = jobTitle.toLowerCase();
  return targets.some((target) => titleKeywords(target).every((k) => t.includes(k)));
}

/**
 * Re-score a graded job with the user's weights, from the per-criterion scores the
 * grader stored. Role fit and skills share the "role" weight. Jobs without criteria
 * keep their original score; ungraded jobs score null.
 */
export function weightedScore(job: Pick<RadarJob, "match_score" | "criteria">, weights: RadarWeights): number | null {
  const c = job.criteria || {};
  const s = (k: string) => (typeof c[k]?.score === "number" ? (c[k]!.score as number) : null);
  const role = [s("role_fit"), s("skills")].filter((v): v is number => v !== null);
  const parts: Array<[number | null, number]> = [
    [role.length ? role.reduce((a, b) => a + b, 0) / role.length : null, weights.role],
    [s("seniority"), weights.seniority],
    [s("salary"), weights.salary],
    [s("location"), weights.location],
  ];
  const usable = parts.filter(([v, w]) => v !== null && w > 0) as Array<[number, number]>;
  const total = usable.reduce((n, [, w]) => n + w, 0);
  if (!total) return typeof job.match_score === "number" ? Math.round(job.match_score) : null;
  return Math.round(usable.reduce((n, [v, w]) => n + v * w, 0) / total);
}

export type HiddenReason = "salary" | "freshness" | "title" | "mode";

/** Filter and rank jobs. Returns the visible jobs (best first) and why the rest were hidden. */
export function applyRadar<T extends RadarJob>(jobs: T[], radar: RadarSettings, now = new Date()) {
  const hidden: Record<HiddenReason, number> = { salary: 0, freshness: 0, title: 0, mode: 0 };
  const visible: Array<T & { radarScore: number | null }> = [];
  for (const job of jobs) {
    const salary = parseSalary(job.salary_range);
    if (radar.salaryMin) {
      if (salary ? salary.low < radar.salaryMin : !radar.includeUnlisted) { hidden.salary++; continue; }
    } else if (!salary && !radar.includeUnlisted) { hidden.salary++; continue; }
    const age = postedAgeDays(job, now);
    if (radar.freshnessDays !== null && age !== null && age > radar.freshnessDays) { hidden.freshness++; continue; }
    if (!titleMatches(job.title, radar.titles)) { hidden.title++; continue; }
    const mode = workModeOf(job);
    if (radar.workModes.length && mode && !radar.workModes.includes(mode)) { hidden.mode++; continue; }
    visible.push({ ...job, radarScore: weightedScore(job, radar.weights) });
  }
  visible.sort((a, b) => (b.radarScore ?? -1) - (a.radarScore ?? -1));
  return { visible, hidden, hiddenTotal: Object.values(hidden).reduce((a, b) => a + b, 0) };
}

/** Grade from a 0–100 score, using the user's score policy (default A 80, B 75). */
export function gradeFor(score: number | null, strong = 80, review = 75): "A" | "B" | "C" | null {
  if (score === null) return null;
  return score >= strong ? "A" : score >= review ? "B" : "C";
}

export const money = (n: number) => `$${Math.round(n / 1000)}k`;

export function radarSummary(r: RadarSettings) {
  const parts = [
    r.salaryMin ? `${money(r.salaryMin)}+${r.includeUnlisted ? " (incl. unlisted)" : ""}` : "Any salary",
    FRESHNESS_OPTIONS.find((f) => f.days === r.freshnessDays)?.label.replace(/^(\d)/, "Last $1") ?? "Any time",
    r.workModes.length ? r.workModes.join(", ") : "Any work mode",
    r.titles.length ? `${r.titles.length} target title${r.titles.length === 1 ? "" : "s"}` : "All titles",
  ];
  return parts.join(" · ");
}
