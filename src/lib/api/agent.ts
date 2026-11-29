import { apiGet, apiPost } from "./client";
import type { UiSettings } from "@/theme/settingsStore";

export interface AgentAction { type: string; [key: string]: unknown }
export interface ProposedAction { action: AgentAction; description: string }
export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface ChatReply { reply: string; actions: ProposedAction[]; agent: string; model: string | null; mode: "ai" | "commands" }
export interface HubAgent {
  id: "builtin" | "external";
  name: string;
  kind: "builtin" | "external";
  can_chat: boolean;
  configured: boolean;
  provider?: string;
  model?: string;
  missing?: string | null;
  bound_to_you?: boolean;
  last_used_at?: string | null;
}
export interface AgentHub { agents: HubAgent[]; endpoints: Array<{ method: string; path: string; what: string }> }

export const sendChat = (messages: ChatMessage[], context: string | null) => apiPost<ChatReply>("/api/agent-chat", { messages, context });
export const applyAgentAction = (action: AgentAction) => apiPost<{ ok: true; summary: string; settings?: UiSettings }>("/api/agent-chat/apply", { action });
export const fetchAgentHub = () => apiGet<AgentHub>("/api/agent-hub");
