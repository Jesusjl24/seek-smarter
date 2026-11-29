import { openAgentChat } from "@/lib/agentBus";
import type { Takeaway } from "@/lib/api/insights";

/** Open the agent chat with this insight as context. */
export function discussTakeaway(t: Takeaway) {
  openAgentChat({ context: `Insight: ${t.title}`, prompt: `${t.title}. ${t.body} What should I do about this in my search?` });
}
