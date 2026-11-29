import { apiGet, apiPost } from "./client";
export const fetchLatestBriefing = () => apiGet<any>("/api/briefings/latest");
export const fetchBriefings = () => apiGet<any[]>("/api/briefings");
export const fetchBriefing = (id: string) => apiGet<any>(`/api/briefings/${id}`);
export const sendJobFeedback = (id: string, action: string, reason?: string, extra?: { note?: string; chips?: string[] }) =>
  apiPost(`/api/jobs/${id}/feedback`, { action, reason, note: extra?.note, chips: extra?.chips });
export const restoreJob = (id: string) => apiPost(`/api/jobs/${id}/restore`);
export interface SetupStatus {
  has_resume: boolean;
  active_searches: number;
  has_target_titles: boolean;
  has_salary_floor: boolean;
  ai_configured: boolean;
  scraper_configured: boolean;
  schedule: { paused: boolean; expression: string | null; timezone: string | null };
}
export const fetchSetupStatus = () => apiGet<SetupStatus>("/api/setup-status");
