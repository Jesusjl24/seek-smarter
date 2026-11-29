/**
 * A tiny bridge so any screen can open the agent chat with context
 * ("Discuss with Agent"). The chat widget subscribes; if it isn't mounted,
 * the request waits until it is.
 */
export interface AgentHandoff {
  /** What the user was looking at, shown in the chat's context banner. */
  context: string;
  /** A ready-to-send question. */
  prompt: string;
}

type Listener = (handoff: AgentHandoff) => void;
const listeners = new Set<Listener>();
let pending: AgentHandoff | null = null;

export function openAgentChat(handoff: AgentHandoff) {
  if (listeners.size) listeners.forEach((l) => l(handoff));
  else pending = handoff;
}

export function onAgentHandoff(listener: Listener) {
  listeners.add(listener);
  if (pending) {
    const p = pending;
    pending = null;
    listener(p);
  }
  return () => {
    listeners.delete(listener);
  };
}
