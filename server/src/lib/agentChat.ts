import type Database from "better-sqlite3";
import { aiKeyName, aiModelName, hasAiKey, type Config } from "../config.js";
import { chatJson } from "../ai.js";
import { decodeRow } from "../db.js";
import { ACTIVE_STAGES, followUpsDue, localDate } from "./applications.js";
import {
  describeAction,
  parseCommand,
  validateAction,
  ACTION_TYPES,
  type AgentAction,
} from "./agentActions.js";
import { computeInsights } from "./market.js";
import { listSources } from "./sources/store.js";
import { getUserSettings, toneInstruction } from "./userSettings.js";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
export interface ProposedAction {
  action: AgentAction;
  description: string;
}
export interface ChatReply {
  reply: string;
  actions: ProposedAction[];
  agent: "builtin";
  model: string | null;
  mode: "ai" | "commands";
}

const MAX_MESSAGES = 12;
const MAX_CHARS = 2000;

/** Clean the incoming conversation: roles, lengths, and count. */
export function sanitizeMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (m): m is { role: string; content: string } =>
        !!m &&
        typeof m === "object" &&
        typeof (m as ChatMessage).content === "string",
    )
    .map(
      (m) =>
        ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content.trim().slice(0, MAX_CHARS),
        }) as ChatMessage,
    )
    .filter((m) => m.content)
    .slice(-MAX_MESSAGES);
}

/** A compact, factual picture of the user's search for the agent. No resume text, no other users. */
export function workspaceSnapshot(
  db: Database.Database,
  config: Config,
  userId: string,
) {
  const prefs = (decodeRow(
    db
      .prepare(
        "SELECT target_titles,salary_min,salary_target,locations,work_arrangements,excluded_titles,excluded_industries,job_goals FROM candidate_preferences WHERE user_id=?",
      )
      .get(userId),
  ) || {}) as Record<string, unknown>;
  const settings = getUserSettings(db, userId);
  const top = db
    .prepare(
      "SELECT j.title,j.company,j.salary_range,j.location,m.grade,m.match_score,m.why_apply FROM jobs j JOIN job_matches m ON m.job_id=j.id AND m.user_id=j.user_id WHERE j.user_id=? AND j.pipeline_status IN ('inbox','shortlist') ORDER BY m.match_score DESC LIMIT 5",
    )
    .all(userId);
  const counts = db
    .prepare(
      "SELECT pipeline_status s,count(*) n FROM jobs WHERE user_id=? GROUP BY pipeline_status",
    )
    .all(userId) as Array<{ s: string; n: number }>;
  const searches = db
    .prepare("SELECT name,active FROM search_profiles WHERE user_id=?")
    .all(userId) as Array<{ name: string; active: number }>;
  const insights = computeInsights(db, userId, { tone: settings.tone });
  const resume = db
    .prepare(
      "SELECT 1 FROM resume_profile WHERE user_id=? AND trim(raw_text)<>''",
    )
    .get(userId);
  return {
    preferences: prefs,
    radar: settings.radar,
    tone: settings.tone,
    has_resume: !!resume,
    sources: listSources(db, userId).map((s) => ({
      name: s.name,
      enabled: s.enabled,
      frequency: s.frequency,
      active: s.supported,
    })),
    saved_searches: searches.map((s) => ({ name: s.name, active: !!s.active })),
    pipeline: Object.fromEntries(counts.map((c) => [c.s, c.n])),
    active_applications: counts
      .filter((c) => ACTIVE_STAGES.includes(c.s))
      .reduce((n, c) => n + c.n, 0),
    follow_ups_due: followUpsDue(
      db,
      userId,
      localDate(config.pipelineCronTimezone),
    ),
    top_matches: top,
    market: {
      salary: insights.salary,
      demand: { last7: insights.demand.last7, prev7: insights.demand.prev7 },
      skills: insights.skills.slice(0, 5),
      sample: insights.sample,
    },
  };
}

const SYSTEM = (
  tone: ReturnType<typeof toneInstruction>,
  context: string | null,
) => `You are the career agent inside Seek Smarter, a personal job-search app for one person in Australia who has a high mental load. Help them decide what to do next in their search, using only the workspace data provided. Keep replies short (under 120 words) and concrete.
Rules:
- Never claim to apply for jobs, contact employers, or send anything. The app never applies on the user's behalf.
- Never invent jobs, employers, salaries, or numbers. If the data doesn't say, say so.
- If the user asks to change a setting, propose it as an action instead of saying it is done. Allowed action types: ${ACTION_TYPES.join(", ")}. Shapes: set_salary_floor {amount: dollars or null}, set_freshness {days: 1|3|7|14|30|null}, set_work_modes {modes: ["Remote"|"Hybrid"|"On-site"]}, add_target_title/remove_target_title {title}, pause_source/resume_source {source:"seek"}, set_source_frequency {frequency:"daily"|"weekly"|"manual"}, pause_saved_search/resume_saved_search {name}, set_theme {theme}, set_tone {tone:"warm"|"direct"}.
- Return JSON only: {"reply": string, "actions": [ ...action objects ]}. Use an empty actions array when nothing should change.
${tone}${context ? `\nThe user opened the chat from: ${context}` : ""}`;

/** Answer a chat turn. Uses the configured AI when available, else the command parser. */
export async function agentReply(
  db: Database.Database,
  config: Config,
  userId: string,
  input: { messages?: unknown; context?: unknown },
): Promise<ChatReply> {
  const messages = sanitizeMessages(input.messages);
  const context =
    typeof input.context === "string" ? input.context.slice(0, 200) : null;
  const last =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const propose = (actions: AgentAction[]): ProposedAction[] => {
    const seen = new Set<string>();
    return actions
      .filter((a) => {
        const k = JSON.stringify(a);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 4)
      .map((action) => ({ action, description: describeAction(action) }));
  };

  if (!hasAiKey(config)) {
    const actions = propose(parseCommand(last));
    return {
      reply: actions.length
        ? "Here's what I can change for you. Tap Apply to confirm."
        : `I can't hold a full conversation yet because AI isn't set up on this server (${aiKeyName(config)} is missing). I can still change things for you: try “raise my salary floor to $150k”, “only show roles from the last 7 days”, “remote only”, or “pause SEEK”.`,
      actions,
      agent: "builtin",
      model: null,
      mode: "commands",
    };
  }

  const tone = getUserSettings(db, userId).tone;
  try {
    const result = (await chatJson(config, {
      system: SYSTEM(toneInstruction(tone), context),
      user: JSON.stringify({
        workspace: workspaceSnapshot(db, config, userId),
        conversation: messages,
      }),
    })) as { reply?: unknown; actions?: unknown };
    const actions = Array.isArray(result.actions)
      ? result.actions.map(validateAction).filter((a): a is AgentAction => !!a)
      : [];
    const reply =
      typeof result.reply === "string" && result.reply.trim()
        ? result.reply.trim().slice(0, 1500)
        : "I'm not sure how to answer that. Could you rephrase it?";
    return {
      reply,
      actions: propose(actions),
      agent: "builtin",
      model: aiModelName(config),
      mode: "ai",
    };
  } catch {
    const actions = propose(parseCommand(last));
    return {
      reply: actions.length
        ? "The AI didn't respond, but I understood this much. Tap Apply to confirm."
        : "The AI didn't respond just now. Please try again in a moment.",
      actions,
      agent: "builtin",
      model: aiModelName(config),
      mode: "commands",
    };
  }
}
