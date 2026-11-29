import type { Config } from "../config.js";
import { hasAiKey } from "../config.js";
import { chatJson } from "../ai.js";

export interface ParsedResume {
  raw_text: string;
  skills_technical: string[];
  skills_soft: string[];
  years_experience: number | null;
  education: string[];
  certifications: string[];
  previous_titles: string[];
  industries: string[];
  summary: string | null;
  /** "ai" when structured by the AI; "text" when only the text was kept. */
  parsed_with: "ai" | "text";
}

const list = (v: unknown) =>
  Array.isArray(v)
    ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean))].slice(0, 40)
    : [];

/**
 * Turn resume text into a profile. The extracted text is always kept as raw_text
 * (grading reads it). With AI available, skills, titles, and a summary are added;
 * without it, or if the AI fails, the text alone is saved so upload still works.
 */
export async function structureResume(
  config: Config,
  rawText: string,
): Promise<ParsedResume> {
  const empty: ParsedResume = {
    raw_text: rawText,
    skills_technical: [],
    skills_soft: [],
    years_experience: null,
    education: [],
    certifications: [],
    previous_titles: [],
    industries: [],
    summary: null,
    parsed_with: "text",
  };
  if (!hasAiKey(config)) return empty;
  try {
    const r = (await chatJson(config, {
      system:
        "Read this resume and return JSON with: skills_technical (string[]), skills_soft (string[]), years_experience (number or null), education (string[]), certifications (string[]), previous_titles (string[], most recent first), industries (string[]), summary (2 sentences, plain English). Only use what the resume says; never invent.",
      user: rawText,
    })) as Record<string, unknown>;
    const years = Number(r.years_experience);
    return {
      raw_text: rawText,
      skills_technical: list(r.skills_technical),
      skills_soft: list(r.skills_soft),
      years_experience:
        Number.isFinite(years) && years >= 0 && years < 70 ? years : null,
      education: list(r.education),
      certifications: list(r.certifications),
      previous_titles: list(r.previous_titles),
      industries: list(r.industries),
      summary:
        typeof r.summary === "string" && r.summary.trim()
          ? r.summary.trim().slice(0, 1000)
          : null,
      parsed_with: "ai",
    };
  } catch {
    return empty;
  }
}
