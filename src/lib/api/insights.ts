import { apiDelete, apiGet, apiPost } from "./client";

export type TakeawayKind = "salary" | "demand" | "skills" | "employers";
export interface Takeaway { key: string; title: string; body: string; kind: TakeawayKind }
export interface Insights {
  generated_at: string;
  categories: Array<{ key: string; label: string; count: number }>;
  category: string;
  sample: { jobs: number; with_salary: number; days: number };
  salary: { n: number; p25: number | null; median: number | null; p75: number | null; floor: number | null; ideal: [number, number] | null; trend_pct: number | null; enough: boolean };
  demand: { last7: number; prev7: number; change_pct: number | null; weekly: Array<{ week_start: string; count: number }>; enough: boolean };
  skills: Array<{ name: string; share: number; count: number; you_have: boolean }>;
  employers: Array<{ name: string; count: number }>;
  takeaways: Takeaway[];
}
export interface Bookmark { id: string; insight_key: string; title: string; body: string; kind: TakeawayKind | null; category: string | null; created_at: string }

export const fetchInsights = (category?: string) => apiGet<Insights>(`/api/insights${category && category !== "all" ? `?category=${encodeURIComponent(category)}` : ""}`);
export const refreshTakeaways = (category?: string) => apiPost<{ takeaways: Takeaway[]; source: "ai" | "script" }>("/api/insights/takeaways", { category });
export const fetchBookmarks = () => apiGet<Bookmark[]>("/api/insights/bookmarks");
export const addBookmark = (t: Takeaway, category: string) => apiPost<Bookmark[]>("/api/insights/bookmarks", { ...t, category });
export const removeBookmark = (idOrKey: string) => apiDelete<{ ok: true }>(`/api/insights/bookmarks/${idOrKey}`);
