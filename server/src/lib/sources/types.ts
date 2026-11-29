import type { Config } from "../../config.js";
import type { ScrapedJob } from "../seekEnrich.js";

/** What every job site adapter receives for one saved search. */
export interface SourceSearchInput {
  keywords: string;
  locations: string[];
  salaryMin?: number | null;
  workType?: string;
  limit?: number;
}

export interface SourceSearchResult {
  jobs: ScrapedJob[];
  diagnostics: {
    message?: string;
    possible_blocking?: boolean;
    [key: string]: unknown;
  };
}

/**
 * One job site. To support a new site (for example Indeed), add an adapter that
 * returns normalised `ScrapedJob`s and register it in `registry.ts`. The pipeline,
 * filters, grading, and UI then work unchanged.
 */
export interface SourceAdapter {
  key: string;
  name: string;
  /** "builtin" adapters ship with the app; "custom" are sites a user added. */
  kind: "builtin" | "custom";
  /** False until a working scraper exists for this site. */
  supported: boolean;
  search(config: Config, input: SourceSearchInput): Promise<SourceSearchResult>;
}
