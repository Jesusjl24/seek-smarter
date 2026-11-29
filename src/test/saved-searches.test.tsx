import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SavedSearchesPanel } from "@/components/search/SavedSearchesPanel";

const search = {
  id: "s1", name: "CRM leadership", target_titles: ["CRM Manager"], locations: ["Sydney"],
  salary_min: 140000, active: true, last_run_at: null, created_at: "now", updated_at: "now",
};
const api = vi.hoisted(() => ({
  fetchSearchProfiles: vi.fn(),
  createSearchProfile: vi.fn(),
  updateSearchProfile: vi.fn(),
  deleteSearchProfile: vi.fn(),
}));
vi.mock("@/lib/api/pipeline", () => api);
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchSearchProfiles.mockResolvedValue([search]);
});

describe("SavedSearchesPanel (G17)", () => {
  it("lists searches with titles, locations, and the salary floor", async () => {
    render(<SavedSearchesPanel />);
    expect(await screen.findByText("CRM leadership")).toBeInTheDocument();
    expect(screen.getByText(/CRM Manager · Sydney · From \$140,000/)).toBeInTheDocument();
  });

  it("edits a search and saves the parsed fields", async () => {
    api.updateSearchProfile.mockResolvedValue({ ...search, name: "CRM heads", target_titles: ["Head of CRM", "CRM Lead"] });
    render(<SavedSearchesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit CRM leadership" }));
    const names = screen.getAllByLabelText("Search name");
    fireEvent.change(names[1], { target: { value: "CRM heads" } });
    fireEvent.change(screen.getAllByLabelText("Target titles")[1], { target: { value: "Head of CRM, CRM Lead," } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.updateSearchProfile).toHaveBeenCalledWith("s1", {
        name: "CRM heads", target_titles: ["Head of CRM", "CRM Lead"], locations: ["Sydney"], salary_min: 140000,
      }),
    );
    expect(await screen.findByText("CRM heads")).toBeInTheDocument();
  });

  it("refuses to add a search without a title", async () => {
    render(<SavedSearchesPanel />);
    await screen.findByText("CRM leadership");
    fireEvent.change(screen.getAllByLabelText("Search name")[0], { target: { value: "Empty" } });
    fireEvent.click(screen.getByRole("button", { name: /Add saved search/ }));
    expect(api.createSearchProfile).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Add at least one target title." }));
  });

  it("deletes a search after confirmation", async () => {
    api.deleteSearchProfile.mockResolvedValue({ ok: true });
    render(<SavedSearchesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete CRM leadership" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.deleteSearchProfile).toHaveBeenCalledWith("s1"));
    await waitFor(() => expect(screen.queryByText("CRM leadership")).not.toBeInTheDocument());
  });
});
