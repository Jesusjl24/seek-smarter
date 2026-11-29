import type { JobWithMatch, PipelineStatus } from "@/types/job";

export const ACTIVE: PipelineStatus[] = ["applied", "screening", "interview", "final_interview", "offer"];
export const CLOSED: PipelineStatus[] = ["rejected", "withdrawn"];
/** Today's date in Sydney as YYYY-MM-DD, matching how the server stores tracking dates. */
export const todayIso = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Split applications into the three groups shown on the page. */
export function groupApplications(jobs: JobWithMatch[], today: string) {
  const active = jobs.filter((j) => ACTIVE.includes(j.pipeline_status));
  const due = active
    .filter((j) => j.follow_up_at && j.follow_up_at <= today)
    .sort((a, b) => String(a.follow_up_at).localeCompare(String(b.follow_up_at)));
  const dueIds = new Set(due.map((j) => j.id));
  const inProgress = active
    .filter((j) => !dueIds.has(j.id))
    .sort((a, b) => String(a.follow_up_at || "9999").localeCompare(String(b.follow_up_at || "9999")));
  const closed = jobs.filter((j) => CLOSED.includes(j.pipeline_status));
  return { due, inProgress, closed };
}

