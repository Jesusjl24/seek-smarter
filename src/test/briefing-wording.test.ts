import { describe, expect, it } from "vitest";
import { emptyPicksMessage } from "@/lib/briefing";

describe("empty picks message (G24)", () => {
  it("never calls a skipped run 'time saved'", () => {
    expect(emptyPicksMessage({ scanned: 16, reasons: ["Upload a resume before scoring jobs"] })).toMatch(/no resume is on file/);
    expect(emptyPicksMessage({ scanned: 4, reasons: ["Scoring skipped: XAI_API_KEY is not configured"] })).toMatch(/AI grading isn't set up/);
    expect(emptyPicksMessage({ scanned: 0, reasons: ["Firecrawl returned 429"] })).toMatch(/No listings were collected/);
    expect(emptyPicksMessage({ scanned: 0, reasons: [] })).toBe("No new listings came in this run.");
    expect(emptyPicksMessage(undefined)).toBe("No new listings came in this run.");
  });
  it("only says 'time saved' when roles were graded and none were strong", () => {
    expect(emptyPicksMessage({ scanned: 9, reasons: [] })).toMatch(/time saved/);
  });
});
