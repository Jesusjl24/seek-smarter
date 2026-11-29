import { describe, expect, it } from "vitest";
import { groupApplications } from "@/lib/applications";
import type { JobWithMatch } from "@/types/job";

const job = (id: string, pipeline_status: string, follow_up_at: string | null) =>
  ({ id, title: id, company: "Acme", pipeline_status, follow_up_at } as unknown as JobWithMatch);

describe("groupApplications (G7)", () => {
  it("puts overdue and due-today follow-ups first, oldest first", () => {
    const g = groupApplications(
      [job("later", "applied", "2026-12-10"), job("today", "interview", "2026-11-29"), job("old", "screening", "2026-11-20"), job("none", "offer", null), job("gone", "rejected", null)],
      "2026-11-29",
    );
    expect(g.due.map((j) => j.id)).toEqual(["old", "today"]);
    expect(g.inProgress.map((j) => j.id)).toEqual(["later", "none"]);
    expect(g.closed.map((j) => j.id)).toEqual(["gone"]);
  });
  it("never treats a closed application as due", () => {
    expect(groupApplications([job("x", "withdrawn", "2026-01-01")], "2026-11-29").due).toEqual([]);
  });
});
