import type { OpinionUnit } from "@/lib/types";
import type { Query, SourceAdapter } from "@/lib/adapters/types";
import { tavilySearch } from "@/lib/search/tavily";

/**
 * Reddit via public JSON endpoints. No key, but polite: a descriptive UA and a
 * conservative limit. If the JSON endpoint is down/blocked, we fall back to
 * Tavily scoped to reddit.com (`include_domains`) so a Reddit source still
 * returns Reddit results. The adapter boundary means if Reddit ever forces us
 * onto a paid API we swap only this file.
 */
const UA = "CereBro/0.1 (opinion research; contact: cerebro)";

interface RedditChild {
  data: {
    body?: string;
    selftext?: string;
    title?: string;
    permalink?: string;
    author?: string;
    created_utc?: number;
    subreddit?: string;
  };
}

async function fetchRedditJson(query: Query): Promise<OpinionUnit[]> {
  // hint, when present, scopes the search to a subreddit.
  const base = query.hint
    ? `https://www.reddit.com/r/${encodeURIComponent(query.hint)}/search.json?restrict_sr=1`
    : `https://www.reddit.com/search.json`;
  const url = `${base}${query.hint ? "&" : "?"}q=${encodeURIComponent(query.text)}&sort=relevance&limit=${query.limit ?? 25}&type=link,comment`;
  const res = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`reddit ${res.status}`); // → triggers fallback
  const data = (await res.json()) as { data?: { children?: RedditChild[] } };
  const children = data.data?.children ?? [];
  return children.flatMap((c): OpinionUnit[] => {
    const d = c.data;
    const text = (d.body ?? d.selftext ?? d.title ?? "").trim();
    if (text.length < 30) return [];
    return [
      {
        snippet: text.replace(/\s+/g, " ").slice(0, 600),
        sourceUrl: d.permalink
          ? `https://www.reddit.com${d.permalink}`
          : "https://www.reddit.com",
        sourceName: d.subreddit ? `r/${d.subreddit}` : "Reddit",
        author: d.author,
        ts: d.created_utc
          ? new Date(d.created_utc * 1000).toISOString()
          : undefined,
      },
    ];
  });
}

export const redditAdapter: SourceAdapter = {
  type: "reddit",
  supports: () => true,
  plan: (target, _category, source) => [
    { text: target.name, hint: source.query, limit: 25 },
  ],
  async fetch(query: Query): Promise<OpinionUnit[]> {
    try {
      return await fetchRedditJson(query);
    } catch {
      // Reddit JSON unavailable — search reddit.com through Tavily instead.
      return tavilySearch({
        query: query.hint ? `${query.text} ${query.hint}` : query.text,
        includeDomains: ["reddit.com"],
        maxResults: query.limit,
        startDate: query.startDate,
        endDate: query.endDate,
      });
    }
  },
};
