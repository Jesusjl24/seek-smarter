import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { applyUiSettings, normalize, uiSettingsStore } from "@/theme/settingsStore";
import { PersonalizationStudio } from "@/components/me/PersonalizationStudio";

const client = vi.hoisted(() => ({ apiGet: vi.fn(), apiPut: vi.fn() }));
vi.mock("@/lib/api/client", () => client);
vi.mock("@/lib/guest", () => ({ isGuest: () => false }));

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  uiSettingsStore.set({ theme: "midnight-studio", density: "airy", tone: "warm" });
});

describe("theme engine (G19)", () => {
  it("writes theme tokens, density, and dark mode onto <html>", () => {
    const root = document.createElement("html");
    applyUiSettings(normalize({ theme: "morning-linen", density: "compact" }), root);
    expect(root.style.getPropertyValue("--background")).toBe("37 50% 96%");
    expect(root.dataset.density).toBe("compact");
    expect(root.classList.contains("dark")).toBe(false);
    applyUiSettings(normalize({ theme: "sunset-editorial" }), root);
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.style.getPropertyValue("--font-heading")).toContain("Playfair");
  });

  it("normalises bad values to safe defaults", () => {
    expect(normalize({ theme: "neon" as never, density: "x" as never, tone: "y" as never, radar: [] as never })).toEqual({ theme: "midnight-studio", density: "airy", tone: "warm", radar: {} });
  });

  it("remembers the choice in this browser for the next visit", () => {
    uiSettingsStore.set({ theme: "crisp-mono" });
    expect(JSON.parse(window.localStorage.getItem("seek-smarter:ui-settings")!)).toMatchObject({ theme: "crisp-mono" });
  });
});

describe("PersonalizationStudio", () => {
  it("applies a theme instantly and saves it to the account", async () => {
    client.apiPut.mockImplementation(async (_path: string, patch: object) => ({ ...uiSettingsStore.get(), ...patch }));
    render(<PersonalizationStudio />);
    fireEvent.click(screen.getByLabelText(/Botanical Calm/));
    expect(document.documentElement.dataset.theme).toBe("botanical-calm");
    await waitFor(() => expect(client.apiPut).toHaveBeenCalledWith("/api/user-settings", { theme: "botanical-calm" }));
    fireEvent.click(screen.getByLabelText(/Direct & Concise/));
    await waitFor(() => expect(uiSettingsStore.get().tone).toBe("direct"));
  });

  it("rolls back and explains when the save fails", async () => {
    client.apiPut.mockRejectedValue(new Error("Network down"));
    render(<PersonalizationStudio />);
    fireEvent.click(screen.getByLabelText(/Compact/));
    expect(await screen.findByText("Network down")).toBeInTheDocument();
    expect(uiSettingsStore.get().density).toBe("airy");
  });
});
