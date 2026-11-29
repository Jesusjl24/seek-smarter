import { describe, expect, it } from "vitest";
import { applyRadar, DEFAULT_WEIGHTS, gradeFor, parseSalary, postedAgeDays, radarFromSaved, titleKeywords, titleMatches, weightedScore, workModeOf, type RadarSettings } from "@/lib/radar";

const now = new Date("2026-11-29T00:00:00Z");
const base: RadarSettings = { salaryMin: 140000, includeUnlisted: true, titles: [], freshnessDays: null, workModes: [], weights: DEFAULT_WEIGHTS };
const crit = (role: number, seniority: number, salary: number, location: number, skills = role) => ({ role_fit: { score: role }, skills: { score: skills }, seniority: { score: seniority }, salary: { score: salary }, location: { score: location } });

describe("parsing (G20)", () => {
  it("reads salary ranges and ignores hourly rates", () => {
    expect(parseSalary("$150,000 - $175,000 per annum")).toEqual({ low: 150000, high: 175000 });
    expect(parseSalary("$160k – $180k + super")).toEqual({ low: 160000, high: 180000 });
    expect(parseSalary("$95 per hour")).toBeNull();
    expect(parseSalary("Competitive")).toBeNull();
  });
  it("turns SEEK's relative dates into an age, counting time since the scrape", () => {
    const scraped = "2026-11-27T00:00:00Z"; // 2 days before now
    expect(postedAgeDays({ date_posted: "3d ago", date_scraped: scraped }, now)).toBeCloseTo(5);
    expect(postedAgeDays({ date_posted: "Just posted", date_scraped: scraped }, now)).toBeCloseTo(2);
    expect(postedAgeDays({ date_posted: "Yesterday", date_scraped: scraped }, now)).toBeCloseTo(3);
    expect(postedAgeDays({ date_posted: "5h ago", date_scraped: scraped }, now)).toBeCloseTo(2);
    expect(postedAgeDays({ date_posted: "2026-11-20", date_scraped: scraped }, now)).toBeCloseTo(9);
    expect(postedAgeDays({ date_posted: "weird", date_scraped: scraped }, now)).toBeCloseTo(2);
    expect(postedAgeDays({ date_posted: null, date_scraped: null }, now)).toBeNull();
  });
  it("detects work mode from the arrangement or location", () => {
    expect(workModeOf({ work_arrangement: "Hybrid", location: "Sydney" })).toBe("Hybrid");
    expect(workModeOf({ work_arrangement: null, location: "Remote (AU)" })).toBe("Remote");
    expect(workModeOf({ work_arrangement: "On-site", location: "" })).toBe("On-site");
    expect(workModeOf({ work_arrangement: null, location: "Sydney NSW" })).toBeNull();
  });
  it("matches titles on their distinctive words", () => {
    expect(titleKeywords("Head of CRM")).toEqual(["crm"]);
    expect(titleMatches("Senior CRM Lead", ["CRM Manager"])).toBe(true);
    expect(titleMatches("Digital Transformation Manager", ["Digital Transformation Lead"])).toBe(true);
    expect(titleMatches("Sales Manager", ["CRM Manager", "Operations Manager"])).toBe(false);
    expect(titleMatches("Anything", [])).toBe(true);
  });
});

describe("weights re-score live", () => {
  const job = { match_score: 70, criteria: crit(90, 50, 40, 100) };
  it("weights criteria, with role fit and skills sharing one weight", () => {
    expect(weightedScore(job, { role: 1, seniority: 0, salary: 0, location: 0 })).toBe(90);
    expect(weightedScore(job, { role: 0, seniority: 0, salary: 1, location: 1 })).toBe(70);
    expect(weightedScore({ match_score: 50, criteria: crit(80, 50, 50, 50, 60) }, { role: 1, seniority: 0, salary: 0, location: 0 })).toBe(70);
  });
  it("falls back to the original score without criteria, and null when ungraded", () => {
    expect(weightedScore({ match_score: 77, criteria: null }, DEFAULT_WEIGHTS)).toBe(77);
    expect(weightedScore({ match_score: null, criteria: null }, DEFAULT_WEIGHTS)).toBeNull();
  });
  it("maps scores to grades with the user's policy", () => {
    expect(gradeFor(85)).toBe("A"); expect(gradeFor(76)).toBe("B"); expect(gradeFor(10)).toBe("C"); expect(gradeFor(null)).toBeNull();
    expect(gradeFor(85, 90, 80)).toBe("B");
  });
});

describe("applyRadar", () => {
  const jobs = [
    { id: "a", title: "Head of CRM", salary_range: "$165k - $185k", work_arrangement: "Hybrid", date_posted: "2d ago", date_scraped: "2026-11-28T00:00:00Z", match_score: 90, criteria: crit(95, 90, 90, 80) },
    { id: "b", title: "CRM Manager", salary_range: "$120k - $130k", work_arrangement: "Hybrid", date_posted: "1d ago", date_scraped: "2026-11-28T00:00:00Z", match_score: 60, criteria: null },
    { id: "c", title: "Operations Manager", salary_range: null, work_arrangement: "On-site", date_posted: "20d ago", date_scraped: "2026-11-28T00:00:00Z", match_score: null, criteria: null },
    { id: "d", title: "Digital Transformation Lead", salary_range: "$160k", work_arrangement: "Remote", date_posted: "Today", date_scraped: "2026-11-28T00:00:00Z", match_score: 80, criteria: crit(70, 95, 95, 100) },
  ];
  it("filters by salary floor and ranks by weighted score, ungraded last", () => {
    const r = applyRadar(jobs, base, now);
    expect(r.visible.map((j) => j.id)).toEqual(["a", "d", "c"]);
    expect(r.hidden.salary).toBe(1);
  });
  it("hides unlisted salaries when asked, and old or off-mode roles", () => {
    expect(applyRadar(jobs, { ...base, includeUnlisted: false }, now).visible.map((j) => j.id)).toEqual(["a", "d"]);
    expect(applyRadar(jobs, { ...base, freshnessDays: 7 }, now).hidden.freshness).toBe(1);
    expect(applyRadar(jobs, { ...base, workModes: ["Remote"] }, now).visible.map((j) => j.id)).toEqual(["d"]);
  });
  it("re-orders instantly when weights change", () => {
    const salaryFirst = applyRadar(jobs, { ...base, weights: { role: 0, seniority: 0, salary: 1, location: 1 } }, now);
    expect(salaryFirst.visible[0].id).toBe("d");
  });
  it("builds settings from saved preferences, keeping only known work modes", () => {
    const r = radarFromSaved({ salary_min: 140000, target_titles: ["CRM Manager"], work_arrangements: ["Remote", "Hybrid", "Office"] }, { freshnessDays: 7, weights: { salary: 50 } });
    expect(r).toMatchObject({ salaryMin: 140000, includeUnlisted: true, titles: ["CRM Manager"], freshnessDays: 7, workModes: ["Remote", "Hybrid"], weights: { role: 40, salary: 50 } });
    expect(radarFromSaved({}, { freshnessDays: null }).freshnessDays).toBeNull();
  });
});
