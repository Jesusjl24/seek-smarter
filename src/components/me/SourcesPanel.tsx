import { useEffect, useState, type FormEvent } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Clock, ExternalLink, Globe, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useToast } from "@/hooks/use-toast";
import { addSource, fetchSources, removeSource, updateSource, type Source, type SourceFrequency } from "@/lib/api/sources";

const FREQUENCY_LABELS: Record<SourceFrequency, string> = {
  daily: "Every scheduled run",
  weekly: "Once a week",
  manual: "Only when I press Run now",
};

const SUGGESTIONS = [
  { name: "Indeed", url: "https://au.indeed.com" },
  { name: "LinkedIn Jobs", url: "https://www.linkedin.com/jobs" },
  { name: "Jora", url: "https://au.jora.com" },
];

export function SourcesPanel() {
  const { toast } = useToast();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetchSources().then(setSources).catch(() => setSources([]));
  }, []);

  const fail = (title: string, e: unknown) => toast({ title, description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
  const replace = (next: Source) => setSources((all) => all?.map((s) => (s.id === next.id ? next : s)) ?? null);

  const change = async (source: Source, patch: { enabled?: boolean; frequency?: SourceFrequency }) => {
    replace({ ...source, ...patch });
    try {
      replace(await updateSource(source.id, patch));
      if (source.source_key === "seek" && patch.enabled === false) toast({ title: "SEEK paused", description: "No new searches will run, and SEEK roles are hidden from Home until you turn it back on." });
    } catch (e) {
      replace(source);
      fail("Couldn't change that source", e);
    }
  };

  const add = async (e?: FormEvent, preset?: { name: string; url: string }) => {
    e?.preventDefault();
    const input = preset ?? { name: name.trim(), url: url.trim() };
    if (!input.name || !input.url) return toast({ title: "Add a name and a web address", variant: "destructive" });
    setAdding(true);
    try {
      const created = await addSource(input);
      setSources((all) => [...(all ?? []), created]);
      setName("");
      setUrl("");
      toast({ title: `${created.name} saved`, description: "It's marked not active until Seek Smarter can read it." });
    } catch (err) {
      fail("Couldn't save that site", err);
    } finally {
      setAdding(false);
    }
  };

  const remove = async (source: Source) => {
    try {
      await removeSource(source.id);
      setSources((all) => all?.filter((s) => s.id !== source.id) ?? null);
    } catch (e) {
      fail("Couldn't remove that site", e);
    }
  };

  const savedHosts = new Set((sources ?? []).map((s) => (s.url ? new URL(s.url).hostname : "")));

  return (
    <section aria-labelledby="sources-h" className="space-y-5 rounded-xl border bg-card p-5 sm:p-6" data-testid="sources-panel">
      <div>
        <h2 id="sources-h" className="text-xl font-semibold">Sources</h2>
        <p className="text-sm text-muted-foreground">Where Seek Smarter looks for jobs. Turning a source off stops its searches and hides its roles from Home.</p>
      </div>

      {sources === null ? (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading sources" />
      ) : (
        <ul className="space-y-3">
          {sources.map((source) => (
            <li key={source.id} className="rounded-xl border bg-background p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Globe className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{source.name}</span>
                    {source.supported ? (
                      <Badge className={source.enabled ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}>{source.enabled ? "Active" : "Paused"}</Badge>
                    ) : (
                      <Badge variant="outline" className="border-warning text-warning">Not active yet</Badge>
                    )}
                    {source.kind === "builtin" && <span className="text-xs text-muted-foreground">Built in</span>}
                  </div>
                  {source.url && (
                    <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                      {new URL(source.url).hostname}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {source.supported
                      ? `${source.jobs_collected} role${source.jobs_collected === 1 ? "" : "s"} collected${source.last_run_at ? ` · last searched ${formatDistanceToNowStrict(new Date(source.last_run_at), { addSuffix: true })}` : " · not searched yet"}`
                      : "Saved for later. Seek Smarter can't read this site yet, so nothing is collected from it."}
                  </p>
                </div>
                {source.supported ? (
                  <Switch aria-label={`${source.enabled ? "Pause" : "Turn on"} ${source.name}`} checked={source.enabled} onCheckedChange={(enabled) => change(source, { enabled })} />
                ) : (
                  <ConfirmDelete
                    title={`Remove ${source.name}?`}
                    description="It's only saved for later, so nothing else changes."
                    onConfirm={() => remove(source)}
                    trigger={<Button size="icon" variant="ghost" aria-label={`Remove ${source.name}`} className="text-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>}
                  />
                )}
              </div>
              {source.supported && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
                  <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <label htmlFor={`freq-${source.id}`} className="text-sm">Search</label>
                  <Select value={source.frequency} onValueChange={(v) => change(source, { frequency: v as SourceFrequency })} disabled={!source.enabled}>
                    <SelectTrigger id={`freq-${source.id}`} className="h-9 w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(FREQUENCY_LABELS) as SourceFrequency[]).map((f) => <SelectItem key={f} value={f}>{FREQUENCY_LABELS[f]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">The schedule's time is set under Daily briefing schedule.</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="space-y-3 rounded-xl border border-dashed p-4">
        <div>
          <h3 className="text-sm font-semibold">Add another job site</h3>
          <p className="text-xs text-muted-foreground">Save sites you'd like watched, like Indeed or a company's careers page. They stay "not active" until Seek Smarter learns to read them.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <label className="sr-only" htmlFor="source-name">Site name</label>
          <Input id="source-name" placeholder="Name, e.g. Atlassian careers" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="sr-only" htmlFor="source-url">Web address</label>
          <Input id="source-url" type="url" placeholder="https://www.example.com/careers" value={url} onChange={(e) => setUrl(e.target.value)} />
          <Button type="submit" disabled={adding}>
            {adding ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}Save site
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Quick add:</span>
          {SUGGESTIONS.filter((s) => !savedHosts.has(new URL(s.url).hostname)).map((s) => (
            <Button key={s.name} type="button" size="sm" variant="outline" className="h-8 rounded-full" disabled={adding} onClick={() => add(undefined, s)}>{s.name}</Button>
          ))}
        </div>
      </form>
    </section>
  );
}
