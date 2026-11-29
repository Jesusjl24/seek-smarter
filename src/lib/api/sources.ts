import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export type SourceFrequency = "daily" | "weekly" | "manual";
export interface Source {
  id: string;
  source_key: string;
  name: string;
  kind: "builtin" | "custom";
  url: string | null;
  enabled: boolean;
  frequency: SourceFrequency;
  status: "active" | "not_active";
  supported: boolean;
  jobs_collected: number;
  last_run_at: string | null;
  created_at: string;
}

export const fetchSources = () => apiGet<Source[]>("/api/sources");
export const updateSource = (id: string, patch: { enabled?: boolean; frequency?: SourceFrequency }) => apiPatch<Source>(`/api/sources/${id}`, patch);
export const addSource = (input: { name: string; url: string }) => apiPost<Source>("/api/sources", input);
export const removeSource = (id: string) => apiDelete<{ ok: true }>(`/api/sources/${id}`);
