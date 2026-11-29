import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SourcesPanel } from "@/components/me/SourcesPanel";

const api = vi.hoisted(() => ({ fetchSources: vi.fn(), updateSource: vi.fn(), addSource: vi.fn(), removeSource: vi.fn() }));
vi.mock("@/lib/api/sources", () => api);
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const seek = { id: "s1", source_key: "seek", name: "SEEK", kind: "builtin", url: "https://www.seek.com.au", enabled: true, frequency: "daily", status: "active", supported: true, jobs_collected: 12, last_run_at: null, created_at: "now" };

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchSources.mockResolvedValue([seek]);
});

describe("SourcesPanel (G21)", () => {
  it("shows SEEK with its count and pauses it", async () => {
    api.updateSource.mockResolvedValue({ ...seek, enabled: false });
    render(<SourcesPanel />);
    expect(await screen.findByText(/12 roles collected/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Pause SEEK" }));
    await waitFor(() => expect(api.updateSource).toHaveBeenCalledWith("s1", { enabled: false }));
    expect(await screen.findByText("Paused")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "SEEK paused" }));
  });

  it("quick-adds Indeed as a not-active site and hides that suggestion", async () => {
    api.addSource.mockResolvedValue({ ...seek, id: "s2", source_key: "custom:au.indeed.com", name: "Indeed", kind: "custom", url: "https://au.indeed.com/", enabled: false, status: "not_active", supported: false, jobs_collected: 0 });
    render(<SourcesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Indeed" }));
    await waitFor(() => expect(api.addSource).toHaveBeenCalledWith({ name: "Indeed", url: "https://au.indeed.com" }));
    expect(await screen.findByText("Not active yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Indeed" })).not.toBeInTheDocument();
  });

  it("explains a rejected site instead of failing silently", async () => {
    api.addSource.mockRejectedValue(new Error("SEEK is already a built-in source"));
    render(<SourcesPanel />);
    await screen.findByText("SEEK");
    fireEvent.change(screen.getByLabelText("Site name"), { target: { value: "Seek" } });
    fireEvent.change(screen.getByLabelText("Web address"), { target: { value: "https://www.seek.com.au" } });
    fireEvent.click(screen.getByRole("button", { name: /Save site/ }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: "SEEK is already a built-in source", variant: "destructive" })));
  });
});
