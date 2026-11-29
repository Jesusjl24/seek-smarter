import { sendChat, type ChatMessage, type ChatReply } from "@/lib/api/agent";

/**
 * A chat-capable agent. The built-in agent talks to this server. External agents
 * (your own, e.g. Grok) work through the token API today; when one can chat live,
 * add a connector here and it appears in the switcher.
 */
export interface AgentConnector {
  id: string;
  name: string;
  canChat: boolean;
  /** Shown when the agent can't chat in the widget. */
  note?: string;
  send?: (messages: ChatMessage[], context: string | null) => Promise<ChatReply>;
}

export const builtinAgent: AgentConnector = { id: "builtin", name: "Seek Smarter agent", canChat: true, send: sendChat };

export const externalAgent: AgentConnector = {
  id: "external",
  name: "Your own agent",
  canChat: false,
  note: "Your own agent (for example Grok) connects through the agent API: it can read your briefing and matches, start runs, and send feedback. Chatting with it here isn't supported yet. See Career Profile → Agents.",
};

export const CONNECTORS: AgentConnector[] = [builtinAgent, externalAgent];

/** Where the user is, in words, for the chat's context banner and the agent's prompt. */
export function workspaceLabel(pathname: string): string {
  if (pathname === "/") return "Home";
  if (pathname.startsWith("/run/jobs/")) return "A job's decision trail";
  const names: Record<string, string> = {
    "/briefing": "Briefing", "/insights": "Insights", "/run": "How this was decided", "/inbox": "Job library",
    "/shortlist": "Shortlist", "/applications": "Applications", "/not-a-fit": "Not a fit", "/settings": "Career Profile",
    "/documents": "Documents", "/ai-lab": "AI Lab",
  };
  return names[pathname] ?? "Seek Smarter";
}

/** Fired after the agent changes a setting, so open screens can reload. */
export const WORKSPACE_CHANGED = "seek-smarter:workspace-changed";
