import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({
  fetchHome: vi.fn(), updateJobStatus: vi.fn(), sendJobFeedback: vi.fn(),
  fetchPreferences: vi.fn(), savePreferences: vi.fn(), updateUi: vi.fn(), refreshCounts: vi.fn(), toast: vi.fn(),
}));
vi.mock("@/lib/api/home", () => ({ fetchHome: m.fetchHome }));
vi.mock("@/lib/api/jobs", () => ({ updateJobStatus: m.updateJobStatus }));
vi.mock("@/lib/api/briefings", () => ({ sendJobFeedback: m.sendJobFeedback }));
vi.mock("@/lib/api/preferences", () => ({ fetchPreferences: m.fetchPreferences, savePreferences: m.savePreferences }));
vi.mock("@/lib/guest", () => ({ isGuest: () => false }));
vi.mock("@/hooks/useUserSettings", () => ({ useUserSettings: () => ({ settings: { tone: "warm" }, update: m.updateUi }) }));
vi.mock("@/components/layout/MainLayout", () => ({ useLayoutContext: () => ({ refreshCounts: m.refreshCounts }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));
vi.mock("@/pages/Briefing", () => ({ default: () => <div>Briefing</div> }));

import Home from "@/pages/Home";
import { greetingFor, headlineFor } from "@/lib/home";

const crit = (r: number, s: number, sal: number, l: number) => ({ role_fit: { score: r }, skills: { score: r }, seniority: { score: s }, salary: { score: sal }, location: { score: l } });
const job = (id: string, title: string, extra: object) => ({
  id, title, company: "Acme", location: "Sydney NSW", salary_range: "$160k - $180k", work_type: "Full time", work_arrangement: "Hybrid",
  date_posted: "1d ago", date_scraped: new Date().toISOString(), job_url: "https://www.seek.com.au/job/1", seek_job_id: id,
  pipeline_status: "inbox", grade: "A", match_score: 85, why_apply: "Strong fit.", risks: null, criteria: crit(85, 85, 85, 85), scored_at: null, is_new: true, ...extra,
});
const home = {
  now: new Date().toISOString(), since: new Date(Date.now() - 86400000).toISOString(), search_started_at: new Date(Date.now() - 15 * 86400000).toISOString(),
  last_run_at: null, has_resume: true,
  pulse: { new_roles: 3, new_top_matches: 2, new_good_matches: 1, application_moves: 0, follow_ups_due: 1, active_applications: 2 },
  preferences: { salary_min: 140000, target_titles: [], work_arrangements: [], policy_strong: 80, policy_review: 75 },
  radar: {},
  matches: [
    job("a", "Head of CRM", { criteria: crit(95, 90, 60, 60) }),
    job("b", "Digital Transformation Lead", { work_arrangement: "Remote", criteria: crit(60, 70, 98, 98) }),
    job("c", "Operations Manager", { salary_range: "$110k", criteria: crit(90, 90, 90, 90) }),
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  m.fetchHome.mockResolvedValue(structuredClone(home));
  m.fetchPreferences.mockResolvedValue({ policy_strong: 80, policy_review: 75, salary_min: 140000 });
  m.savePreferences.mockResolvedValue({});
  m.updateUi.mockResolvedValue(undefined);
});
const renderHome = () => render(<MemoryRouter><Home /></MemoryRouter>);
const titles = () => screen.getAllByTestId("match-card").map((c) => within(c).getByRole("heading").textContent);

describe("Home (G20)", () => {
  it("greets by time of day and writes a tone-aware headline", () => {
    expect(greetingFor(new Date(2026, 10, 29, 8))).toBe("Good morning");
    expect(greetingFor(new Date(2026, 10, 29, 14))).toBe("Good afternoon");
    expect(greetingFor(new Date(2026, 10, 29, 20))).toBe("Good evening");
    expect(headlineFor(home as never, 2, "warm")).toBe("2 strong roles are waiting for you.");
    expect(headlineFor(home as never, 2, "direct")).toBe("2 strong matches.");
    expect(headlineFor({ ...home, has_resume: false } as never, 0, "warm")).toBe("3 roles are waiting for your resume.");
  });

  it("shows the pulse and ranks matches, hiding ones below the salary floor", async () => {
    renderHome();
    expect(await screen.findByTestId("since-pulse")).toHaveTextContent("Top matches");
    expect(screen.getByText(/Week 3 of your search/)).toBeInTheDocument();
    expect(titles()).toEqual(["Head of CRM", "Digital Transformation Lead"]);
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 2 of 3");
  });

  it("re-filters live from the radar and saves the change", async () => {
    renderHome();
    await screen.findByTestId("radar");
    fireEvent.click(screen.getByRole("button", { name: /Tune your radar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remote", pressed: false }));
    expect(titles()).toEqual(["Digital Transformation Lead"]);
    await waitFor(() => expect(m.savePreferences).toHaveBeenCalledWith(expect.objectContaining({ work_arrangements: ["Remote"], salary_min: 140000 })), { timeout: 2000 });
    expect(m.updateUi).toHaveBeenCalledWith({ radar: expect.objectContaining({ includeUnlisted: true, freshnessDays: 30 }) });
  });

  it("shortlists and passes from a card", async () => {
    m.updateJobStatus.mockResolvedValue(undefined);
    m.sendJobFeedback.mockResolvedValue(undefined);
    renderHome();
    const first = (await screen.findAllByTestId("match-card"))[0];
    fireEvent.click(within(first).getByRole("button", { name: /Shortlist/ }));
    await waitFor(() => expect(m.updateJobStatus).toHaveBeenCalledWith("a", "shortlist"));
    expect(await within(first).findByRole("button", { name: /Shortlisted/ })).toBeDisabled();
    fireEvent.click(within(screen.getAllByTestId("match-card")[1]).getByRole("button", { name: "Pass" }));
    await waitFor(() => expect(m.sendJobFeedback).toHaveBeenCalledWith("b", "not_for_me"));
    await waitFor(() => expect(titles()).toEqual(["Head of CRM"]));
  });

  it("surfaces ungraded roles when there's no resume instead of hiding them", async () => {
    m.fetchHome.mockResolvedValue({ ...structuredClone(home), has_resume: false, matches: [job("x", "CRM Lead", { grade: null, match_score: null, criteria: null })] });
    renderHome();
    expect(await screen.findByText(/1 role passed your filters/)).toBeInTheDocument();
    expect(screen.getByText(/Upload your resume and I'll grade it/)).toBeInTheDocument();
  });
});
