import type { SourceAdapter } from "./types.js";

export const NOT_ACTIVE_MESSAGE =
  "This site is saved but not active yet: Seek Smarter can't read it until a scraper is built for it.";

/**
 * Placeholder for a site the user added (Indeed, a company careers page, ...).
 * It never fetches anything. A future version can replace this with an adapter
 * that learns the site's layout (for example Firecrawl plus AI extraction).
 */
export function customAdapter(key: string, name: string): SourceAdapter {
  return {
    key,
    name,
    kind: "custom",
    supported: false,
    async search() {
      return { jobs: [], diagnostics: { message: NOT_ACTIVE_MESSAGE } };
    },
  };
}
