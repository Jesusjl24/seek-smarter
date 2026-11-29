import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { Config } from "../config.js";
import { hasAiKey } from "../config.js";
import { chatJson } from "../ai.js";
import { takeawayKey, type Insights, type Takeaway } from "./market.js";
import { toneInstruction, type Tone } from "./userSettings.js";

const KINDS = new Set(["salary", "demand", "skills", "employers"]);

/**
 * Ask the AI to turn the computed numbers into takeaways in the user's tone.
 * It only sees the aggregates, never raw listings, and must not add facts.
 * Falls back to the scripted takeaways on any problem.
 */
export async function aiTakeaways(
  config: Config,
  insights: Insights,
  tone: Tone,
): Promise<{ takeaways: Takeaway[]; source: "ai" | "script" }> {
  if (!hasAiKey(config))
    return { takeaways: insights.takeaways, source: "script" };
  try {
    const result = (await chatJson(config, {
      system: `You are a career coach reading job-market numbers for one job seeker. Return JSON {"takeaways":[{"kind":"salary|demand|skills|employers","title":"under 8 words","body":"1-2 sentences"}]} with 2 to 4 items. Use only the numbers provided. Never invent figures, employers, or trends. Mention sample sizes when they are small. ${toneInstruction(tone)}`,
      user: JSON.stringify({
        category: insights.category,
        sample: insights.sample,
        salary: insights.salary,
        demand: { ...insights.demand, weekly: undefined },
        skills: insights.skills,
        employers: insights.employers,
      }),
    })) as {
      takeaways?: Array<{ kind?: string; title?: string; body?: string }>;
    };
    const takeaways = (result.takeaways || [])
      .filter(
        (t) =>
          t &&
          typeof t.title === "string" &&
          typeof t.body === "string" &&
          KINDS.has(String(t.kind)),
      )
      .slice(0, 4)
      .map((t) => ({
        kind: t.kind as Takeaway["kind"],
        title: t.title!.slice(0, 120),
        body: t.body!.slice(0, 600),
        key: takeawayKey(t.title!, t.body!),
      }));
    return takeaways.length
      ? { takeaways, source: "ai" }
      : { takeaways: insights.takeaways, source: "script" };
  } catch {
    return { takeaways: insights.takeaways, source: "script" };
  }
}

export function listBookmarks(db: Database.Database, userId: string) {
  return db
    .prepare(
      "SELECT id,insight_key,title,body,kind,category,created_at FROM insight_bookmarks WHERE user_id=? ORDER BY created_at DESC",
    )
    .all(userId);
}

export function saveBookmark(
  db: Database.Database,
  userId: string,
  body: Record<string, unknown>,
) {
  const title = String(body.title || "")
    .trim()
    .slice(0, 120);
  const text = String(body.body || "")
    .trim()
    .slice(0, 600);
  if (!title || !text)
    return { ok: false as const, error: "A bookmark needs a title and text" };
  const key =
    typeof body.key === "string" && /^[a-f0-9]{16}$/.test(body.key)
      ? body.key
      : takeawayKey(title, text);
  db.prepare(
    "INSERT OR IGNORE INTO insight_bookmarks(id,user_id,insight_key,title,body,kind,category,created_at) VALUES(?,?,?,?,?,?,?,?)",
  ).run(
    randomUUID(),
    userId,
    key,
    title,
    text,
    KINDS.has(String(body.kind)) ? String(body.kind) : null,
    typeof body.category === "string" ? body.category.slice(0, 120) : null,
    new Date().toISOString(),
  );
  return { ok: true as const, bookmarks: listBookmarks(db, userId) };
}

export function deleteBookmark(
  db: Database.Database,
  userId: string,
  idOrKey: string,
) {
  const r = db
    .prepare(
      "DELETE FROM insight_bookmarks WHERE user_id=? AND (id=? OR insight_key=?)",
    )
    .run(userId, idOrKey, idOrKey);
  return r.changes > 0;
}
