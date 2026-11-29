import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { Check, Loader2, MapPin, Send, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyAgentAction, type ChatMessage, type ProposedAction } from "@/lib/api/agent";
import { onAgentHandoff } from "@/lib/agentBus";
import { CONNECTORS, WORKSPACE_CHANGED, workspaceLabel } from "@/lib/agents";
import { uiSettingsStore } from "@/theme/settingsStore";
import { cn } from "@/lib/utils";

type Turn = ChatMessage & { id: number; actions?: Array<ProposedAction & { state: "pending" | "applying" | "applied" | "dismissed" | "failed"; result?: string }> };

const QUICK_PROMPTS = [
  "What should I apply to today?",
  "How's my search going?",
  "Raise my salary floor to $150k",
  "Only show roles from the last 7 days",
  "Pause SEEK searches",
];

let nextId = 1;

/** Floating career agent: bottom-right on every signed-in screen. */
export function AgentChat({ guest = false }: { guest?: boolean }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [agentId, setAgentId] = useState(CONNECTORS[0].id);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const agent = CONNECTORS.find((c) => c.id === agentId) ?? CONNECTORS[0];
  const place = workspaceLabel(pathname);
  const context = handoff ? `${place} · ${handoff}` : place;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, busy]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  const send = async (text: string, ctx = context) => {
    const content = text.trim();
    if (!content || busy || !agent.send) return;
    const history: Turn[] = [...turns, { id: nextId++, role: "user", content }];
    setTurns(history);
    setDraft("");
    setBusy(true);
    try {
      const reply = await agent.send(history.map(({ role, content: c }) => ({ role, content: c })), ctx);
      setTurns((t) => [...t, { id: nextId++, role: "assistant", content: reply.reply, actions: reply.actions.map((a) => ({ ...a, state: "pending" as const })) }]);
    } catch (e) {
      setTurns((t) => [...t, { id: nextId++, role: "assistant", content: e instanceof Error ? `Something went wrong: ${e.message}` : "Something went wrong. Please try again." }]);
    } finally {
      setBusy(false);
    }
  };

  // "Discuss with Agent" from anywhere in the app.
  useEffect(
    () =>
      onAgentHandoff((h) => {
        setOpen(true);
        setAgentId("builtin");
        setHandoff(h.context);
        setDraft(h.prompt);
      }),
    [],
  );

  const setActionState = (turnId: number, index: number, patch: Partial<NonNullable<Turn["actions"]>[number]>) =>
    setTurns((all) => all.map((t) => (t.id === turnId ? { ...t, actions: t.actions?.map((a, i) => (i === index ? { ...a, ...patch } : a)) } : t)));

  const apply = async (turn: Turn, index: number) => {
    const proposed = turn.actions![index];
    setActionState(turn.id, index, { state: "applying" });
    try {
      const result = await applyAgentAction(proposed.action);
      if (result.settings) uiSettingsStore.set(result.settings);
      setActionState(turn.id, index, { state: "applied", result: result.summary });
      window.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED));
    } catch (e) {
      setActionState(turn.id, index, { state: "failed", result: e instanceof Error ? e.message : "Couldn't make that change" });
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(draft);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open your career agent"
          className="fixed bottom-5 right-5 z-50 flex h-14 items-center gap-2 rounded-full bg-primary pl-4 pr-5 font-semibold text-primary-foreground shadow-xl transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 animate-in fade-in-0 zoom-in-95"
          data-testid="agent-launcher"
        >
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">Ask your agent</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Career agent"
          className="fixed inset-x-0 bottom-0 z-50 flex h-[85vh] flex-col overflow-hidden rounded-t-2xl border bg-card shadow-2xl animate-in slide-in-from-bottom-4 fade-in-0 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[400px] sm:rounded-2xl"
          data-testid="agent-chat"
        >
          <header className="flex items-center gap-2 border-b px-3 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
            <Select value={agentId} onValueChange={setAgentId}>
              <SelectTrigger className="h-9 flex-1 border-0 bg-transparent px-2 font-semibold shadow-none focus:ring-1" aria-label="Choose agent"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CONNECTORS.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="icon" variant="ghost" onClick={() => setOpen(false)} aria-label="Close agent"><X className="h-4 w-4" /></Button>
          </header>

          <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground" data-testid="agent-context">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Looking at: <span className="font-medium text-foreground">{context}</span></span>
            {handoff && <button type="button" onClick={() => setHandoff(null)} className="ml-auto shrink-0 underline-offset-2 hover:underline">Clear</button>}
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto scroll-smooth p-3" aria-live="polite">
            {guest ? (
              <p className="rounded-xl bg-muted/50 p-3 text-sm">The agent works with your own saved roles and settings. Sign in to use it.</p>
            ) : !agent.canChat ? (
              <p className="rounded-xl bg-muted/50 p-3 text-sm">{agent.note}</p>
            ) : (
              <>
                {!turns.length && (
                  <div className="space-y-3">
                    <p className="rounded-2xl rounded-bl-md bg-muted/60 p-3 text-sm">
                      Hi. I can see your matches, applications, and market numbers. Ask me what to do next, or tell me what to change. I'll always ask before changing anything, and I never apply for you.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PROMPTS.map((p) => (
                        <button key={p} type="button" onClick={() => send(p)} className="min-h-9 rounded-full border bg-background px-3 text-left text-xs font-medium transition-colors hover:border-primary hover:text-primary">{p}</button>
                      ))}
                    </div>
                  </div>
                )}
                {turns.map((turn) => (
                  <div key={turn.id} className={cn("flex flex-col gap-2", turn.role === "user" ? "items-end" : "items-start")}>
                    <p className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl p-3 text-sm animate-in fade-in-0 slide-in-from-bottom-1", turn.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted/60")}>{turn.content}</p>
                    {turn.actions?.map((a, i) => (
                      <div key={i} className="w-full max-w-[85%] rounded-xl border bg-background p-3 text-sm" data-testid="proposed-action">
                        <p className="font-medium">{a.description}</p>
                        {a.state === "applied" ? (
                          <p className="mt-1.5 flex items-center gap-1 text-success"><Check className="h-4 w-4" aria-hidden="true" />Done</p>
                        ) : a.state === "dismissed" ? (
                          <p className="mt-1.5 text-muted-foreground">Left as it is.</p>
                        ) : a.state === "failed" ? (
                          <p className="mt-1.5 text-destructive">{a.result}</p>
                        ) : (
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" onClick={() => apply(turn, i)} disabled={a.state === "applying"} className="h-8">
                              {a.state === "applying" && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}Apply
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setActionState(turn.id, i, { state: "dismissed" })} className="h-8">Not now</Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Thinking…</p>}
              </>
            )}
          </div>

          {!guest && agent.canChat && (
            <form onSubmit={onSubmit} className="flex items-end gap-2 border-t p-3">
              <label htmlFor="agent-input" className="sr-only">Message your agent</label>
              <Textarea
                id="agent-input"
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
                placeholder="Ask or tell me what to change…"
                className="max-h-32 min-h-10 resize-none"
              />
              <Button type="submit" size="icon" disabled={busy || !draft.trim()} aria-label="Send"><Send className="h-4 w-4" /></Button>
            </form>
          )}
        </section>
      )}
    </>
  );
}

