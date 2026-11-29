import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const api = vi.hoisted(() => ({ sendChat: vi.fn(), applyAgentAction: vi.fn(), fetchAgentHub: vi.fn() }));
vi.mock("@/lib/api/agent", () => api);

import { AgentChat } from "@/components/agent/AgentChat";
import { openAgentChat } from "@/lib/agentBus";
import { WORKSPACE_CHANGED, workspaceLabel } from "@/lib/agents";
import { uiSettingsStore } from "@/theme/settingsStore";

const renderChat = (path = "/", guest = false) => render(<MemoryRouter initialEntries={[path]}><AgentChat guest={guest} /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  api.sendChat.mockResolvedValue({
    reply: "Your floor is $140k. Want me to raise it?",
    actions: [{ action: { type: "set_salary_floor", amount: 150000 }, description: "Set your salary floor to $150k (also used by your next search)" }],
    agent: "builtin", model: null, mode: "commands",
  });
});

describe("AgentChat (G23)", () => {
  it("opens from the launcher, shows where you are, and offers quick prompts", () => {
    renderChat("/insights");
    fireEvent.click(screen.getByRole("button", { name: "Open your career agent" }));
    expect(screen.getByTestId("agent-context")).toHaveTextContent("Looking at: Insights");
    expect(screen.getByRole("button", { name: "What should I apply to today?" })).toBeInTheDocument();
  });

  it("sends a quick prompt with context and applies a proposed change only when asked", async () => {
    api.applyAgentAction.mockResolvedValue({ ok: true, summary: "Set your salary floor to $150k" });
    const changed = vi.fn();
    window.addEventListener(WORKSPACE_CHANGED, changed);
    renderChat("/");
    fireEvent.click(screen.getByRole("button", { name: "Open your career agent" }));
    fireEvent.click(screen.getByRole("button", { name: "Raise my salary floor to $150k" }));
    await waitFor(() => expect(api.sendChat).toHaveBeenCalledWith([{ role: "user", content: "Raise my salary floor to $150k" }], "Home"));
    const card = await screen.findByTestId("proposed-action");
    expect(api.applyAgentAction).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(api.applyAgentAction).toHaveBeenCalledWith({ type: "set_salary_floor", amount: 150000 }));
    expect(await within(card).findByText("Done")).toBeInTheDocument();
    expect(changed).toHaveBeenCalled();
    window.removeEventListener(WORKSPACE_CHANGED, changed);
  });

  it("lets the user decline a change, and reports a failed one", async () => {
    api.sendChat.mockResolvedValueOnce({ reply: "Two options.", actions: [
      { action: { type: "set_freshness", days: 7 }, description: "Only show roles posted in the last 7 days" },
      { action: { type: "pause_source", source: "seek" }, description: "Pause SEEK searches" },
    ], agent: "builtin", model: null, mode: "commands" });
    api.applyAgentAction.mockRejectedValue(new Error("SEEK isn't set up for this account"));
    renderChat();
    fireEvent.click(screen.getByRole("button", { name: "Open your career agent" }));
    fireEvent.change(screen.getByLabelText("Message your agent"), { target: { value: "tighten things up" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    const cards = await screen.findAllByTestId("proposed-action");
    fireEvent.click(within(cards[0]).getByRole("button", { name: "Not now" }));
    expect(within(cards[0]).getByText("Left as it is.")).toBeInTheDocument();
    fireEvent.click(within(cards[1]).getByRole("button", { name: "Apply" }));
    expect(await within(cards[1]).findByText("SEEK isn't set up for this account")).toBeInTheDocument();
  });

  it("applies theme changes instantly", async () => {
    api.sendChat.mockResolvedValueOnce({ reply: "Sure.", actions: [{ action: { type: "set_theme", theme: "crisp-mono" }, description: "Switch to the Crisp Mono theme" }], agent: "builtin", model: null, mode: "ai" });
    api.applyAgentAction.mockResolvedValue({ ok: true, summary: "x", settings: { theme: "crisp-mono", density: "airy", tone: "warm", radar: {} } });
    renderChat();
    fireEvent.click(screen.getByRole("button", { name: "Open your career agent" }));
    fireEvent.click(screen.getByRole("button", { name: "How's my search going?" }));
    fireEvent.click(within(await screen.findByTestId("proposed-action")).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(uiSettingsStore.get().theme).toBe("crisp-mono"));
  });

  it("opens with an insight from Discuss with Agent", async () => {
    renderChat("/insights");
    act(() => openAgentChat({ context: "Insight: Power BI keeps coming up", prompt: "Power BI keeps coming up. What should I do?" }));
    expect(await screen.findByTestId("agent-context")).toHaveTextContent("Insights · Insight: Power BI keeps coming up");
    expect(screen.getByLabelText("Message your agent")).toHaveValue("Power BI keeps coming up. What should I do?");
  });

  it("explains that your own agent works through the API, and guests must sign in", () => {
    const { unmount } = renderChat("/", true);
    fireEvent.click(screen.getByRole("button", { name: "Open your career agent" }));
    expect(screen.getByText(/Sign in to use it/)).toBeInTheDocument();
    unmount();
    expect(workspaceLabel("/run/jobs/abc")).toBe("A job's decision trail");
    expect(workspaceLabel("/nowhere")).toBe("Seek Smarter");
  });
});
