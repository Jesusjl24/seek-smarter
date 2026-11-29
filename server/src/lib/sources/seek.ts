import { scrapeSeek } from "../seekScrape.js";
import type { SourceAdapter } from "./types.js";

/** SEEK, via the existing scraper (Firecrawl when configured, else a direct request). */
export const seekAdapter: SourceAdapter = {
  key: "seek",
  name: "SEEK",
  kind: "builtin",
  supported: true,
  search: (config, input) => scrapeSeek(config, input),
};
