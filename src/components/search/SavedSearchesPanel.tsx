import { useEffect, useState, type ReactNode } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/hooks/use-toast";
import {
  createSearchProfile,
  deleteSearchProfile,
  fetchSearchProfiles,
  updateSearchProfile,
  type SavedSearch,
} from "@/lib/api/pipeline";

type Draft = { name: string; titles: string; locations: string; salary: string };
const EMPTY: Draft = { name: "", titles: "", locations: "", salary: "" };

const splitList = (value: string) =>
  value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const toDraft = (s: SavedSearch): Draft => ({
  name: s.name,
  titles: s.target_titles.join(", "),
  locations: s.locations.join(", "),
  salary: s.salary_min == null ? "" : String(s.salary_min),
});

const toInput = (d: Draft) => ({
  name: d.name.trim(),
  target_titles: splitList(d.titles),
  locations: splitList(d.locations),
  salary_min: d.salary.trim() ? Number(d.salary) : null,
});

const formatSalary = (value: number | null) =>
  value == null ? "No salary floor" : `From $${Math.round(value).toLocaleString("en-AU")}`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function SearchFields({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Search name">
        <Input aria-label="Search name" placeholder="e.g. CRM leadership" value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} />
      </Field>
      <Field label="Target titles (comma separated)">
        <Input aria-label="Target titles" placeholder="e.g. CRM Manager, Head of CRM" value={draft.titles} onChange={(e) => onChange({ ...draft, titles: e.target.value })} />
      </Field>
      <Field label="Locations (comma separated)">
        <Input aria-label="Locations" placeholder="e.g. Sydney, Remote" value={draft.locations} onChange={(e) => onChange({ ...draft, locations: e.target.value })} />
      </Field>
      <Field label="Minimum salary (AUD, optional)">
        <Input aria-label="Minimum salary" type="number" min={0} placeholder="e.g. 140000" value={draft.salary} onChange={(e) => onChange({ ...draft, salary: e.target.value })} />
      </Field>
    </div>
  );
}

export function SavedSearchesPanel() {
  const { toast } = useToast();
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchSearchProfiles()
      .then(setSearches)
      .catch((e) => toast({ title: "Could not load saved searches", description: e instanceof Error ? e.message : undefined, variant: "destructive" }))
      .finally(() => setLoading(false));
  }, [toast]);

  const fail = (title: string) => (e: unknown) =>
    toast({ title, description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });

  const validate = (d: Draft) => {
    if (!d.name.trim()) return "Give the search a name.";
    if (!splitList(d.titles).length) return "Add at least one target title.";
    if (d.salary.trim() && !(Number(d.salary) >= 0)) return "Minimum salary must be a positive number.";
    return null;
  };

  const add = async () => {
    const problem = validate(draft);
    if (problem) return toast({ title: problem, variant: "destructive" });
    setBusy(true);
    try {
      const created = await createSearchProfile(toInput(draft));
      setSearches((items) => [created, ...items]);
      setDraft(EMPTY);
      toast({ title: "Saved search added", description: "It runs with your next briefing." });
    } catch (e) {
      fail("Could not add saved search")(e);
    } finally {
      setBusy(false);
    }
  };

  const save = async (id: string) => {
    const problem = validate(editDraft);
    if (problem) return toast({ title: problem, variant: "destructive" });
    setBusy(true);
    try {
      const updated = await updateSearchProfile(id, toInput(editDraft));
      setSearches((items) => items.map((s) => (s.id === id ? updated : s)));
      setEditingId(null);
      toast({ title: "Saved search updated" });
    } catch (e) {
      fail("Could not update saved search")(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteSearchProfile(id);
      setSearches((items) => items.filter((s) => s.id !== id));
      toast({ title: "Saved search deleted", description: "Jobs it already found stay in your library." });
    } catch (e) {
      fail("Could not delete saved search")(e);
    }
  };

  const toggle = async (id: string, active: boolean) => {
    try {
      const updated = await updateSearchProfile(id, { active });
      setSearches((items) => items.map((s) => (s.id === id ? updated : s)));
    } catch (e) {
      fail("Could not change saved search")(e);
    }
  };

  return (
    <section className="space-y-4 rounded-lg border p-4" data-testid="saved-searches">
      <div>
        <h2 className="font-semibold">Saved searches</h2>
        <p className="text-sm text-muted-foreground">Active searches run with every briefing. Pause one to skip it without losing it.</p>
      </div>
      <SearchFields draft={draft} onChange={setDraft} />
      <Button size="sm" onClick={add} disabled={busy}>
        <Plus className="mr-1 h-4 w-4" />
        Add saved search
      </Button>
      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      ) : !searches.length ? (
        <p className="text-sm text-muted-foreground">No saved searches yet. Add one above so the next briefing has something to look for.</p>
      ) : (
        <ul className="divide-y">
          {searches.map((search) => (
            <li key={search.id} className="py-3">
              {editingId === search.id ? (
                <div className="space-y-2">
                  <SearchFields draft={editDraft} onChange={setEditDraft} />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => save(search.id)} disabled={busy}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{search.name}</p>
                    <p className="text-xs text-muted-foreground break-words">
                      {search.target_titles.join(", ") || "No titles"} · {search.locations.join(", ") || "Any location"} · {formatSalary(search.salary_min)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Switch aria-label={`${search.active ? "Pause" : "Resume"} ${search.name}`} checked={search.active} onCheckedChange={(active) => toggle(search.id, active)} />
                    <Button size="icon" variant="ghost" aria-label={`Edit ${search.name}`} onClick={() => { setEditingId(search.id); setEditDraft(toDraft(search)); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <ConfirmDelete
                      title={`Delete “${search.name}”?`}
                      description="This search stops running. Jobs it already found stay in your library."
                      onConfirm={() => remove(search.id)}
                      trigger={
                        <Button size="icon" variant="ghost" aria-label={`Delete ${search.name}`} className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      }
                    />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
