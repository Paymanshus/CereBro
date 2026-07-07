import type { OpinionUnit } from "@/lib/types";
import type { Query, SourceAdapter } from "@/lib/adapters/types";

/**
 * Hacker News via the free Algolia API (no key, no rate-limit pain). Pulls
 * comment-level text — the closest thing HN has to an "opinion unit".
 */
const ALGOLIA = "https://hn.algolia.com/api/v1/search";

interface AlgoliaHit {
  objectID: string;
  comment_text?: string;
  story_title?: string;
  author?: string;
  created_at?: string;
}

function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
}

export const hnAdapter: SourceAdapter = {
  type: "hn",
  supports: () => true, // HN has opinions on most tech/product topics
  plan: (target, _category, source) => [
    { text: target.name, hint: source.query, limit: 40 },
  ],
  async fetch(query: Query): Promise<OpinionUnit[]> {
    const url = `${ALGOLIA}?query=${encodeURIComponent(query.text)}&tags=comment&hitsPerPage=${query.limit ?? 40}`;
    const res = await fetch(url, { headers: { "User-Agent": "CereBro/0.1" } });
    if (!res.ok) return [];
    const data = (await res.json()) as { hits: AlgoliaHit[] };
    return data.hits
      .filter((h) => h.comment_text)
      .map((h) => ({
        snippet: stripHtml(h.comment_text!).slice(0, 600),
        sourceUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
        sourceName: "Hacker News",
        author: h.author,
        ts: h.created_at,
      }))
      .filter((u) => u.snippet.length > 30);
  },
};
