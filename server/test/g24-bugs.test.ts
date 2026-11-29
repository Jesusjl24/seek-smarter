// @vitest-environment node
import { describe, expect, it } from "vitest";
import { LOCATION_LINE, parseJobDetailPage, SALARY_PATTERN } from "../src/lib/seekEnrich.js";
import { asSentences, formatBriefingSummary } from "../src/lib/pipeline.js";

const page = (lines: string[]) => lines.join("\n");

describe("SEEK detail parsing (G24)", () => {
  it("doesn't mistake SEEK's field labels for the company", () => {
    const job = parseJobDetailPage("123456789", page([
      "# Head of CRM",
      "Location",
      "Sydney NSW (Hybrid)",
      "Harbour Bank",
      "Salary",
      "$165,000 – $185,000 per annum + super",
      "Work type",
      "Full time",
      "Posted 3d ago",
      "We are consolidating three CRM platforms into one and need a senior leader to own the roadmap and the team.",
    ]));
    expect(job).not.toBeNull();
    expect(job!.company).toBe("Harbour Bank");
    expect(job!.location).toMatch(/^Sydney/);
    expect(job!.salary_range).toBe("$165,000 – $185,000 per annum + super");
  });

  it("tells a place from an employer that contains a place", () => {
    for (const place of ["Sydney NSW (Hybrid)", "Parramatta, Sydney NSW", "Melbourne CBD", "Sydney", "Remote", "Brisbane QLD"])
      expect(LOCATION_LINE.test(place), place).toBe(true);
    for (const employer of ["NSW Health", "Sydney Water", "Harbour Bank", "Melbourne Water Corporation"])
      expect(LOCATION_LINE.test(employer), employer).toBe(false);
    const job = parseJobDetailPage("987654321", ["# Operations Manager", "NSW Health", "Parramatta, Sydney NSW", "$150k – $165k per annum"].join("\n"));
    expect(job!.company).toBe("NSW Health");
  });

  it("keeps the whole salary phrase, including k amounts and units", () => {
    const grab = (t: string) => t.match(SALARY_PATTERN)?.[0];
    expect(grab("Pays $150,000 - $170,000 per annum, flexible")).toBe("$150,000 - $170,000 per annum");
    expect(grab("$150k - $170k + super")).toBe("$150k - $170k + super");
    expect(grab("$95 per hour")).toBe("$95 per hour");
    expect(grab("$160k to $180k p.a.")).toBe("$160k to $180k p.a.");
    expect(grab("Up to $200,000 package")).toBe("$200,000");
  });
});

describe("summary wording (G24)", () => {
  it("joins reasons as separate sentences", () => {
    expect(asSentences(["upload a resume before scoring jobs", "Firecrawl returned 429."])).toBe("Upload a resume before scoring jobs. Firecrawl returned 429.");
    expect(asSentences(["", "  "])).toBe("");
  });
  it("no longer runs reasons into each other", () => {
    const text = formatBriefingSummary({ scanned: 6, worth_your_time: 0, filtered_out: 0 }, {}, ["Upload a resume before scoring jobs", "SEEK may be blocking automated requests"]);
    expect(text).toContain("Upload a resume before scoring jobs. SEEK may be blocking automated requests.");
  });
});
