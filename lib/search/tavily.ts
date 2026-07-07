import type { OpinionUnit } from "@/lib/types";
import { tavilyConfig } from "@/lib/search/config";

/**
 * Thin Tavily `/search` client. Auth is a Bearer header (per the API docs).
 * `includeDomains` scopes a search to specific sites; `excludeDomains` carves
 * domains out — together they keep each source's results cleanly separated
 * (open web = "everything except the other selected sources"). With no key it
 * yields nothing rather than throwing, so a run still proceeds without it.
 */
export interface TavilyOpts {
  query: string;
  maxResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  startDate?: string;
  endDate?: string;
}

export async function tavilySearch(opts: TavilyOpts): Promise<OpinionUnit[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];

  const startDate = opts.startDate ?? tavilyConfig.startDate;
  const endDate = opts.endDate ?? tavilyConfig.endDate;

  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      query: opts.query,
      search_depth: tavilyConfig.searchDepth,
      max_results: opts.maxResults ?? tavilyConfig.maxResults,
      ...(tavilyConfig.topic ? { topic: tavilyConfig.topic } : {}),
      ...(opts.includeDomains?.length
        ? { include_domains: opts.includeDomains }
        : {}),
      ...(opts.excludeDomains?.length
        ? { exclude_domains: opts.excludeDomains }
        : {}),
      ...(startDate ? { start_date: startDate } : {}),
      ...(endDate ? { end_date: endDate } : {}),
    }),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    results?: { url: string; title?: string; content?: string }[];
  };
  return (data.results ?? [])
    .filter((r) => r.content)
    .map((r) => ({
      snippet: r.content!.replace(/\s+/g, " ").slice(0, 600),
      sourceUrl: r.url,
      sourceName: hostOf(r.url),
    }));
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}
