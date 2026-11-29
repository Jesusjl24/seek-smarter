import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export interface SavedSearch {
  id: string;
  name: string;
  target_titles: string[];
  locations: string[];
  salary_min: number | null;
  active: boolean;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}
export type SavedSearchInput = {
  name: string;
  target_titles: string[];
  locations: string[];
  salary_min: number | null;
};

export const runSavedSearchesNow = () =>
  apiPost<{ totals: number; profiles: Array<{ status: string }> }>("/api/pipeline/run", { force: true });
export const fetchSearchProfiles = () => apiGet<SavedSearch[]>("/api/search-profiles");
export const createSearchProfile = (input: SavedSearchInput) => apiPost<SavedSearch>("/api/search-profiles", input);
export const updateSearchProfile = (id: string, input: Partial<SavedSearchInput> & { active?: boolean }) =>
  apiPatch<SavedSearch>(`/api/search-profiles/${id}`, input);
export const setSearchProfileActive = (id: string, active: boolean) => updateSearchProfile(id, { active });
export const deleteSearchProfile = (id: string) => apiDelete<{ ok: true }>(`/api/search-profiles/${id}`);
