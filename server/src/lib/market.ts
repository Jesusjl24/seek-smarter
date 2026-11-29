import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { decodeRow } from "../db.js";
import { type Tone } from "./userSettings.js";

/** Fewer samples than this and a number is shown as "not enough data yet". */
export const MIN_SAMPLE = 3;
const DAY = 86400000;

export const SKILLS: Array<{ name: string; pattern: RegExp }> = [
  { name: "Salesforce", pattern: /salesforce/ },
  { name: "HubSpot", pattern: /hubspot/ },
  { name: "Microsoft Dynamics", pattern: /dynamics\s*(365|crm)?/ },
  { name: "SAP", pattern: /\bsap\b/ },
  { name: "Power BI", pattern: /power\s*bi/ },
  { name: "Tableau", pattern: /tableau/ },
  { name: "SQL", pattern: /\bsql\b/ },
  { name: "Agile", pattern: /\bagile\b|\bscrum\b/ },
  {
    name: "Change management",
    pattern: /change management|organisational change|organizational change/,
  },
  { name: "Stakeholder management", pattern: /stakeholder/ },
  {
    name: "Process improvement",
    pattern: /process improvement|continuous improvement|lean|six sigma/,
  },
  {
    name: "Customer journey / CX",
    pattern: /customer (journey|experience)|\bcx\b/,
  },
  { name: "Data & analytics", pattern: /analytics|data[- ]driven|insights/ },
  { name: "Automation", pattern: /automation|automate/ },
  {
    name: "AI",
    pattern:
      /\bai\b|artificial intelligence|machine learning|gen(erative)? ?ai/,
  },
  { name: "Budget / P&L", pattern: /budget|p&l|profit and loss/ },
  { name: "Vendor management", pattern: /vendor|supplier management/ },
  {
    name: "Project / program delivery",
    pattern: /program(me)? (management|delivery)|project management|pmo/,
  },
  {
    name: "Marketing automation",
    pattern: /marketing automation|braze|marketo|salesforce marketing cloud/,
  },
  {
    name: "Customer data platforms",
    pattern: /customer data platform|\bcdp\b|segment\.com/,
  },
];

const GENERIC = new Set([
  "manager",
  "lead",
  "head",
  "senior",
  "snr",
  "of",
  "the",
  "and",
  "director",
  "officer",
  "specialist",
  "principal",
]);
export function titleKeywords(title: string): string[] {
  const words = title
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter((w) => w && !GENERIC.has(w));
  return words.length
    ? words
    : title.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Annual salary range in dollars, or null for hourly/daily rates and unlisted pay. */
export function parseSalaryRange(
  raw?: string | null,
): { low: number; high: number } | null {
  if (!raw) return null;
  const text = raw.toLowerCase().replace(/,/g, "");
  if (/per hour|p\/h|\/hr|hourly|per day|daily rate|p\/d/.test(text))
    return null;
  const values = [...text.matchAll(/\$?\s*(\d+(?:\.\d+)?)\s*(k\b)?/g)]
    .map((m) => Number(m[1]) * (m[2] ? 1000 : 1))
    .filter((n) => Number.isFinite(n) && n >= 20000 && n <= 1000000);
  if (!values.length) return null;
  return { low: Math.min(...values), high: Math.max(...values) };
}

const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q,
    lo = Math.floor(pos),
    hi = Math.ceil(pos);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
};

type JobRow = {
  id: string;
  title: string;
  company: string;
  salary_range: string | null;
  description_snippet: string;
  full_description: string | null;
  date_scraped: string;
};

export interface Insights {
  generated_at: string;
  categories: Array<{ key: string; label: string; count: number }>;
  category: string;
  sample: { jobs: number; with_salary: number; days: number };
  salary: {
    n: number;
    p25: number | null;
    median: number | null;
    p75: number | null;
    floor: number | null;
    ideal: [number, number] | null;
    trend_pct: number | null;
    enough: boolean;
  };
  demand: {
    last7: number;
    prev7: number;
    change_pct: number | null;
    weekly: Array<{ week_start: string; count: number }>;
    enough: boolean;
  };
  skills: Array<{
    name: string;
    share: number;
    count: number;
    you_have: boolean;
  }>;
  employers: Array<{ name: string; count: number }>;
  takeaways: Takeaway[];
}
export interface Takeaway {
  key: string;
  title: string;
  body: string;
  kind: "salary" | "demand" | "skills" | "employers";
}

/** Bucket a job into the first target title it matches. */
export function categoryOf(title: string, targets: string[]): string {
  const t = title.toLowerCase();
  const hit = targets.find((target) =>
    titleKeywords(target).every((k) => t.includes(k)),
  );
  return hit ?? "other";
}

export function computeInsights(
  db: Database.Database,
  userId: string,
  opts: { category?: string; tone?: Tone; now?: Date } = {},
): Insights {
  const now = opts.now ?? new Date();
  const tone = opts.tone ?? "warm";
  const prefs = (decodeRow(
    db
      .prepare(
        "SELECT target_titles,salary_min,salary_target FROM candidate_preferences WHERE user_id=?",
      )
      .get(userId),
  ) || {}) as {
    target_titles?: string[];
    salary_min?: number | null;
    salary_target?: number | null;
  };
  const targets = Array.isArray(prefs.target_titles) ? prefs.target_titles : [];
  const since = new Date(now.getTime() - 90 * DAY).toISOString();
  const all = db
    .prepare(
      "SELECT id,title,company,salary_range,description_snippet,full_description,date_scraped FROM jobs WHERE user_id=? AND date_scraped>=?",
    )
    .all(userId, since) as JobRow[];

  const counts = new Map<string, number>();
  for (const j of all) {
    const c = categoryOf(j.title, targets);
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  const categories = [
    { key: "all", label: "All roles", count: all.length },
    ...targets.map((t) => ({ key: t, label: t, count: counts.get(t) || 0 })),
    ...(counts.get("other")
      ? [{ key: "other", label: "Other roles", count: counts.get("other")! }]
      : []),
  ];
  const category = categories.some((c) => c.key === opts.category)
    ? opts.category!
    : "all";
  const jobs =
    category === "all"
      ? all
      : all.filter((j) => categoryOf(j.title, targets) === category);

  // Salary: midpoint of each advertised range.
  const salaried = jobs
    .map((j) => ({ j, s: parseSalaryRange(j.salary_range) }))
    .filter((x): x is { j: JobRow; s: { low: number; high: number } } => !!x.s);
  const mids = salaried
    .map((x) => (x.s.low + x.s.high) / 2)
    .sort((a, b) => a - b);
  const recentMids = salaried
    .filter(
      (x) => now.getTime() - new Date(x.j.date_scraped).getTime() <= 30 * DAY,
    )
    .map((x) => (x.s.low + x.s.high) / 2)
    .sort((a, b) => a - b);
  const olderMids = salaried
    .filter(
      (x) => now.getTime() - new Date(x.j.date_scraped).getTime() > 30 * DAY,
    )
    .map((x) => (x.s.low + x.s.high) / 2)
    .sort((a, b) => a - b);
  const trend =
    recentMids.length >= MIN_SAMPLE && olderMids.length >= MIN_SAMPLE
      ? Math.round(
          ((quantile(recentMids, 0.5)! - quantile(olderMids, 0.5)!) /
            quantile(olderMids, 0.5)!) *
            100,
        )
      : null;
  const floor = prefs.salary_min ?? null;
  const ideal: [number, number] | null = prefs.salary_target
    ? [
        Math.max(floor ?? 0, prefs.salary_target - 15000),
        prefs.salary_target + 15000,
      ]
    : null;

  // Demand: roles collected per week.
  const inWindow = (from: number, to: number) =>
    jobs.filter((j) => {
      const age = now.getTime() - new Date(j.date_scraped).getTime();
      return age >= from * DAY && age < to * DAY;
    }).length;
  const last7 = inWindow(0, 7),
    prev7 = inWindow(7, 14);
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(now.getTime() - (8 - i) * 7 * DAY);
    return {
      week_start: start.toISOString().slice(0, 10),
      count: inWindow((7 - i) * 7, (8 - i) * 7),
    };
  });

  // Skills: share of listings that mention each skill, against the resume.
  const resume = db
    .prepare(
      "SELECT raw_text,skills_technical,skills_soft FROM resume_profile WHERE user_id=?",
    )
    .get(userId) as
    | { raw_text?: string; skills_technical?: string; skills_soft?: string }
    | undefined;
  const resumeText = [
    resume?.raw_text,
    resume?.skills_technical,
    resume?.skills_soft,
  ]
    .join(" ")
    .toLowerCase();
  const skills = SKILLS.map((skill) => {
    const count = jobs.filter((j) =>
      skill.pattern.test(
        `${j.title} ${j.description_snippet} ${j.full_description || ""}`.toLowerCase(),
      ),
    ).length;
    return {
      name: skill.name,
      count,
      share: jobs.length ? Math.round((count / jobs.length) * 100) : 0,
      you_have: !!resumeText.trim() && skill.pattern.test(resumeText),
    };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const employerCounts = new Map<string, number>();
  for (const j of jobs)
    employerCounts.set(j.company, (employerCounts.get(j.company) || 0) + 1);
  const employers = [...employerCounts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count }));

  const insights: Omit<Insights, "takeaways"> = {
    generated_at: now.toISOString(),
    categories,
    category,
    sample: { jobs: jobs.length, with_salary: salaried.length, days: 90 },
    salary: {
      n: mids.length,
      p25: quantile(mids, 0.25),
      median: quantile(mids, 0.5),
      p75: quantile(mids, 0.75),
      floor,
      ideal,
      trend_pct: trend,
      enough: mids.length >= MIN_SAMPLE,
    },
    demand: {
      last7,
      prev7,
      change_pct:
        prev7 >= MIN_SAMPLE
          ? Math.round(((last7 - prev7) / prev7) * 100)
          : null,
      weekly,
      enough: jobs.length >= MIN_SAMPLE,
    },
    skills,
    employers,
  };
  return {
    ...insights,
    takeaways: scriptTakeaways(
      insights,
      tone,
      category === "all" ? "your target roles" : category,
    ),
  };
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;
export const takeawayKey = (title: string, body: string) =>
  createHash("sha256").update(`${title}\n${body}`).digest("hex").slice(0, 16);

/** Plain takeaways from the numbers, written in the user's tone. Used when AI is off, and as the AI's facts. */
export function scriptTakeaways(
  i: Omit<Insights, "takeaways">,
  tone: Tone,
  scope: string,
): Takeaway[] {
  const direct = tone === "direct";
  const out: Array<Omit<Takeaway, "key">> = [];
  if (i.salary.enough && i.salary.median) {
    const vsFloor = i.salary.floor ? i.salary.median - i.salary.floor : null;
    out.push({
      kind: "salary",
      title: direct
        ? `Median ${k(i.salary.median)}`
        : `${scope[0].toUpperCase()}${scope.slice(1)} pay around ${k(i.salary.median)}`,
      body: direct
        ? `Middle half ${k(i.salary.p25!)}–${k(i.salary.p75!)} (${i.salary.n} ads).${vsFloor !== null ? ` ${vsFloor >= 0 ? `${k(vsFloor)} above` : `${k(-vsFloor)} below`} your floor.` : ""}${i.salary.trend_pct !== null ? ` ${i.salary.trend_pct >= 0 ? "+" : ""}${i.salary.trend_pct}% vs last month.` : ""}`
        : `Most advertised salaries sit between ${k(i.salary.p25!)} and ${k(i.salary.p75!)}, based on ${i.salary.n} ads that listed pay.${vsFloor !== null ? (vsFloor >= 0 ? ` That's comfortably above your ${k(i.salary.floor!)} floor, so you can negotiate from strength.` : ` That's below your ${k(i.salary.floor!)} floor, so the right roles will be the senior end of the market.`) : ""}`,
    });
  }
  if (i.demand.enough) {
    const change = i.demand.change_pct;
    out.push({
      kind: "demand",
      title: direct
        ? `${i.demand.last7} new roles this week`
        : change !== null && change > 10
          ? "Hiring is picking up"
          : change !== null && change < -10
            ? "A quieter week for new roles"
            : "Steady flow of new roles",
      body: direct
        ? `${i.demand.last7} this week vs ${i.demand.prev7} last week${change !== null ? ` (${change >= 0 ? "+" : ""}${change}%)` : ""}.`
        : `I found ${i.demand.last7} matching role${i.demand.last7 === 1 ? "" : "s"} this week, compared with ${i.demand.prev7} the week before.${change !== null && change < -10 ? " Quiet weeks are normal. It's a good time to polish your materials." : " Keep your saved searches running so nothing slips past."}`,
    });
  }
  const gap = i.skills.find((s) => !s.you_have && s.share >= 25);
  const strength = i.skills.find((s) => s.you_have);
  if (gap) {
    out.push({
      kind: "skills",
      title: direct
        ? `Gap: ${gap.name} (${gap.share}% of ads)`
        : `${gap.name} keeps coming up`,
      body: direct
        ? `${gap.share}% of ads mention it; your resume doesn't. Add adjacent experience if you have it.`
        : `${gap.share}% of the ads I've seen mention ${gap.name}, and your resume doesn't yet. If you've used something similar, it's worth naming it.${strength ? ` Your ${strength.name} experience is a strength here (${strength.share}% of ads ask for it).` : ""}`,
    });
  } else if (strength) {
    out.push({
      kind: "skills",
      title: direct
        ? `Strength: ${strength.name}`
        : `Your ${strength.name} experience is in demand`,
      body: `${strength.share}% of matching ads ask for ${strength.name}, and it's on your resume.`,
    });
  }
  if (i.employers.length) {
    const top = i.employers[0];
    out.push({
      kind: "employers",
      title: direct
        ? `${top.name}: ${top.count} roles`
        : `${top.name} is hiring repeatedly`,
      body: direct
        ? `Repeat hirers: ${i.employers
            .slice(0, 3)
            .map((e) => `${e.name} (${e.count})`)
            .join(", ")}.`
        : `${top.name} has posted ${top.count} roles like yours recently. Repeat hirers are often worth a direct approach, even outside a listing.`,
    });
  }
  return out.map((t) => ({ ...t, key: takeawayKey(t.title, t.body) }));
}
