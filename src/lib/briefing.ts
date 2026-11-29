/**
 * What to say when a briefing has no apply-now picks. Only call it "time saved"
 * when roles were actually graded and none were strong; otherwise say why.
 */
export function emptyPicksMessage(stats: { scanned?: number; reasons?: string[] } | null | undefined): string {
  const reasons = (stats?.reasons ?? []).join(" ").toLowerCase();
  if (/resume/.test(reasons)) return "No roles were graded because no resume is on file yet. Upload one and the next run will grade everything that passed your filters.";
  if (/not configured|scoring skipped/.test(reasons)) return "Roles weren't graded this run because AI grading isn't set up on the server.";
  if (/firecrawl|seek|blocked|no parseable/.test(reasons) && !stats?.scanned) return "No listings were collected this run, so there was nothing to grade. See the notes above for why.";
  if (!stats?.scanned) return "No new listings came in this run.";
  return "No A-grade roles in this run. Nothing here was worth your time, so that's time saved.";
}
