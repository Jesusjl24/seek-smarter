import { apiGet } from "./client";

export interface HomeMatch {
  id: string;
  title: string;
  company: string;
  location: string;
  salary_range: string | null;
  work_type: string | null;
  work_arrangement: string | null;
  date_posted: string | null;
  date_scraped: string;
  job_url: string;
  seek_job_id: string;
  pipeline_status: "inbox" | "shortlist";
  grade: "A" | "B" | "C" | "D" | null;
  match_score: number | null;
  why_apply: string | null;
  risks: string | null;
  criteria: Record<string, { label?: string; score: number | null; note?: string | null }> | null;
  scored_at: string | null;
  is_new: boolean;
}

export interface HomeData {
  now: string;
  since: string;
  search_started_at: string | null;
  last_run_at: string | null;
  has_resume: boolean;
  pulse: { new_roles: number; new_top_matches: number; new_good_matches: number; application_moves: number; follow_ups_due: number; active_applications: number };
  preferences: { salary_min: number | null; target_titles: string[]; work_arrangements: string[]; policy_strong: number; policy_review: number };
  radar: Record<string, unknown>;
  /** Jobs hidden because their source is turned off in Sources. */
  paused_source_jobs?: number;
  matches: HomeMatch[];
}

export const fetchHome = () => apiGet<HomeData>("/api/home");
