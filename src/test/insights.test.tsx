import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { onAgentHandoff, openAgentChat } from "@/lib/agentBus";

const api = vi.hoisted(() => ({ fetchInsights: vi.fn(), refreshTakeaways: vi.fn(), fetchBookmarks: vi.fn(), addBookmark: vi.fn(), removeBookmark: vi.fn() }));
vi.mock("@/lib/api/insights", () => api);
vi.mock("@/lib/guest", () => ({ isGuest: () => false }));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

import Insights from "@/pages/Insights";
import { InsightsStrip } from "@/components/home/InsightsStrip";

const takeaway = { key: "aaaaaaaaaaaaaaaa", kind: "skills", title: "Power BI keeps coming up", body: "38% of ads mention it." };
const data = {
  generated_at: "now",
  categories: [{ key: "all", label: "All roles", count: 20 }, { key: "CRM Manager", label: "CRM Manager", count: 8 }],
  category: "all",
  sample: { jobs: 20, with_salary: 12, days: 90 },
  salary: { n: 12, p25: 145000, median: 158000, p75: 172000, floor: 140000, ideal: [150000, 180000], trend_pct: 3, enough: true },
  demand: { last7: 6, prev7: 4, change_pct: 50, weekly: Array.from({ length: 8 }, (_, i) => ({ week_start: `2026-10-0${i + 1}`, count: i })), enough: true },
  skills: [{ name: "Power BI", share: 38, count: 8, you_have: false }, { name: "Salesforce", share: 60, count: 12, you_have: true }],
  employers: [{ name: "Harbour Bank", count: 3 }],
  takeaways: [takeaway],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchInsights.mockResolvedValue(structuredClone(data));
  api.fetchBookmarks.mockResolvedValue([]);
});

describe("Insights (G22)", () => {
  it("shows three signal tiles with sample sizes and switches category", async () => {
    render(<MemoryRouter><Insights /></MemoryRouter>);
    const tiles = await screen.findAllByTestId("signal-tile");
    expect(tiles).toHaveLength(3);
    expect(tiles[0]).toHaveTextContent("$158k");
    expect(tiles[0]).toHaveTextContent("12 ads with pay · +3% vs last month");
    expect(tiles[1]).toHaveTextContent("+50% vs last week (4)");
    expect(tiles[2]).toHaveTextContent("Power BI");
    fireEvent.click(screen.getByRole("tab", { name: /CRM Manager/ }));
    await waitFor(() => expect(api.fetchInsights).toHaveBeenLastCalledWith("CRM Manager"));
  });

  it("bookmarks a takeaway and lists it under saved insights", async () => {
    api.addBookmark.mockResolvedValue([{ id: "b1", insight_key: takeaway.key, title: takeaway.title, body: takeaway.body, kind: "skills", category: "all", created_at: "now" }]);
    render(<MemoryRouter><Insights /></MemoryRouter>);
    const card = (await screen.findAllByTestId("takeaway"))[0];
    fireEvent.click(within(card).getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(api.addBookmark).toHaveBeenCalledWith(takeaway, "all"));
    expect(await screen.findByRole("heading", { name: "Saved insights" })).toBeInTheDocument();
  });

  it("falls back politely when AI rewriting isn't available", async () => {
    api.refreshTakeaways.mockResolvedValue({ takeaways: [takeaway], source: "script" });
    render(<MemoryRouter><Insights /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Rewrite with AI/ }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "AI isn't available right now" })));
  });

  it("hands a takeaway to the agent chat with context", async () => {
    const seen: Array<{ context: string; prompt: string }> = [];
    const off = onAgentHandoff((h) => seen.push(h));
    render(<MemoryRouter><InsightsStrip /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Discuss with Agent" }));
    expect(seen[0]).toEqual({ context: "Insight: Power BI keeps coming up", prompt: expect.stringContaining("What should I do about this") });
    off();
  });
});

describe("agent bus", () => {
  it("holds a handoff until the chat subscribes", () => {
    openAgentChat({ context: "c", prompt: "p" });
    const got: string[] = [];
    const off = onAgentHandoff((h) => got.push(h.prompt));
    expect(got).toEqual(["p"]);
    off();
  });
});
