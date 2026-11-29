import { useEffect, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Bot, Loader2, Plug, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fetchAgentHub, type AgentHub as AgentHubT, type HubAgent } from "@/lib/api/agent";

function Status({ agent }: { agent: HubAgent }) {
  if (agent.id === "builtin")
    return agent.configured ? <Badge className="bg-success text-success-foreground">Ready</Badge> : <Badge variant="outline" className="border-warning text-warning">Commands only</Badge>;
  return agent.last_used_at ? <Badge className="bg-success text-success-foreground">Connected</Badge> : <Badge variant="outline">Not used yet</Badge>;
}

/** Bring-your-own-agent hub: the built-in agent's status and how to connect your own. */
export function AgentHub() {
  const [hub, setHub] = useState<AgentHubT | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchAgentHub().then(setHub).catch(() => setFailed(true));
  }, []);
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <section aria-labelledby="agents-h" className="space-y-5 rounded-xl border bg-card p-5 sm:p-6" data-testid="agent-hub">
      <div>
        <h2 id="agents-h" className="text-xl font-semibold">Agents</h2>
        <p className="text-sm text-muted-foreground">Who can help with your search, and how to connect your own AI agent.</p>
      </div>
      {failed ? (
        <p className="text-sm text-destructive">Couldn't load your agents.</p>
      ) : !hub ? (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading agents" />
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {hub.agents.map((agent) => (
              <li key={agent.id} className="rounded-xl border bg-background p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {agent.id === "builtin" ? <Sparkles className="h-5 w-5" aria-hidden="true" /> : <Bot className="h-5 w-5" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{agent.name}</span><Status agent={agent} /></div>
                    {agent.id === "builtin" ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {agent.configured
                          ? `Chats in the bottom-right corner using ${agent.provider} (${agent.model}). It proposes changes; you approve them.`
                          : `AI isn't set up on the server (${agent.missing} is missing), so the chat only understands simple commands like “raise my floor to $150k”.`}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {agent.last_used_at
                          ? `Last used the agent API ${formatDistanceToNowStrict(new Date(agent.last_used_at), { addSuffix: true })}.`
                          : "Connect an agent such as Grok to read your briefing and matches, start runs, and send feedback."}
                        {agent.bound_to_you === false && " The agent token is bound to another account on this server."}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-dashed p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Plug className="h-4 w-4" aria-hidden="true" />Connect your own agent</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Ask whoever runs this server for the agent token (it's set as <code className="rounded bg-muted px-1">AGENT_API_TOKEN</code>, and never shown in the app).</li>
              <li>Give your agent the token and this address: <code className="break-all rounded bg-muted px-1">{origin}</code></li>
              <li>It sends the token as <code className="rounded bg-muted px-1">Authorization: Bearer …</code> on these calls:</li>
            </ol>
            <ul className="mt-3 divide-y rounded-lg border bg-background text-sm">
              {hub.endpoints.map((e) => (
                <li key={`${e.method} ${e.path}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2">
                  <code className="w-12 shrink-0 text-xs font-semibold text-primary">{e.method}</code>
                  <code className="break-all text-xs">{e.path}</code>
                  <span className="text-xs text-muted-foreground sm:ml-auto">{e.what}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Agents can never apply for jobs. Drafts and changes always wait for you.</p>
          </div>
        </>
      )}
    </section>
  );
}
