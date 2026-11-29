import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SetupChecklist, describeCron, scheduleSentence } from "@/components/briefing/SetupChecklist";
import type { SetupStatus } from "@/lib/api/briefings";

const base: SetupStatus = {
  has_resume: false, active_searches: 0, has_target_titles: true, has_salary_floor: true,
  ai_configured: true, scraper_configured: true, schedule: { paused: true, expression: null, timezone: null },
};

describe("SetupChecklist", () => {
  it("lists what is left to do", () => {
    render(<MemoryRouter><SetupChecklist status={base} /></MemoryRouter>);
    expect(screen.getByText("Getting started: 2 steps left")).toBeInTheDocument();
    expect(screen.getByText("Upload your resume")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a search" })).toHaveAttribute("href", "/settings");
  });
  it("disappears once setup is complete", () => {
    const { container } = render(<MemoryRouter><SetupChecklist status={{ ...base, has_resume: true, active_searches: 2 }} /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });
  it("describes the schedule in plain words and says when it is paused", () => {
    expect(describeCron("0 6 * * *")).toBe("every day at 6:00 am");
    expect(describeCron("30 17 * * 1-5")).toBe("every weekday at 5:30 pm");
    expect(describeCron("*/5 * * * *")).toBe("on the schedule */5 * * * *");
    expect(scheduleSentence(base)).toMatch(/paused/);
  });
});
