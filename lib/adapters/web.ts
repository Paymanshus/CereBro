import type { OpinionUnit } from "@/lib/types";
import type { Query, SourceAdapter } from "@/lib/adapters/types";
import { tavilyConfig } from "@/lib/search/config";
import { tavilySearch } from "@/lib/search/tavily";

/**
 * Open-web adapter behind a swappable SearchProvider. Two shapes of web source
 * share it:
 *   - site-scoped (X, TechPowerUp, Hugging Face…) → `includeDomains` on the query
 *   - "Open web" (the catch-all) → `excludeDomains` (injected by `gather` with
 *     the other selected sources' domains) so it never duplicates them.
 * Default impl is Tavily; Exa/Brave/SerpAPI can drop in via `setSearchProvider`.
 */
export interface SearchProvider {
  search(query: Query): Promise<OpinionUnit[]>;
}

const tavilyProvider: SearchProvider = {
  search: (query) =>
    tavilySearch({
      query: query.hint ? `${query.text} ${query.hint}` : query.text,
      maxResults: query.limit,
      includeDomains: query.includeDomains,
      excludeDomains: query.excludeDomains,
      startDate: query.startDate,
      endDate: query.endDate,
    }),
};

let provider: SearchProvider = tavilyProvider;
/** Swap the search backend (tests, or moving to Exa/Brave/etc.). */
export function setSearchProvider(p: SearchProvider) {
  provider = p;
}

export const webAdapter: SourceAdapter = {
  type: "web",
  supports: () => true,
  plan: (target, _category, source, opts) => [
    {
      text: target.name,
      limit: opts?.maxResults ?? tavilyConfig.maxResults,
      startDate: opts?.startDate,
      endDate: opts?.endDate,
      // Site-scoped sources restrict to their domains; the open-web source
      // leaves this empty and gets excludeDomains from gather instead.
      includeDomains: source.openWeb ? undefined : source.domains,
    },
  ],
  fetch: (query) => provider.search(query),
};
