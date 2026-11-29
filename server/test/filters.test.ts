// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deterministicFilter } from "../src/lib/dealbreakers.js";

const job = (title: string) => ({ title, company: "Example", salary_range: "$160k - $180k", work_type: "Full time", description_snippet: "" });

describe("gatekeeper title exclusions (G18)", () => {
  it("drops a listing whose title matches an excluded title, case-insensitively", () => {
    const result = deterministicFilter(job("Senior Sales Operations Manager"), { salary_min: 140000, excluded_titles: ["sales"] });
    expect(result.reason).toBe("title");
    expect(result.humanReason).toContain("a title you asked to skip (sales)");
    expect(result.evidence).toEqual([{ kind: "title", text: "Senior Sales Operations Manager" }]);
  });

  it("keeps listings when no excluded title matches, and ignores blank entries", () => {
    expect(deterministicFilter(job("Operations Manager"), { salary_min: 140000, excluded_titles: ["", "  ", "sales"] }).reason).toBeNull();
  });

  it("still reports salary before title when both apply", () => {
    expect(deterministicFilter({ ...job("Sales Manager"), salary_range: "$90k" }, { salary_min: 140000, excluded_titles: ["sales"] }).reason).toBe("below_salary");
  });
});
