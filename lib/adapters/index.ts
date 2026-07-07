import { SOURCES, type AdapterType, type SourceDef } from "@/lib/sources";
import type { Category, OpinionUnit, Target } from "@/lib/types";
import type { PlanOptions, SourceAdapter } from "@/lib/adapters/types";
import { hnAdapter } from "@/lib/adapters/hn";
import { redditAdapter } from "@/lib/adapters/reddit";
import { webAdapter } from "@/lib/adapters/web";

export type { SourceAdapter, Query } from "@/lib/adapters/types";

const REGISTRY: Record<AdapterType, SourceAdapter> = {
  hn: hnAdapter,
  reddit: redditAdapter,
  web: webAdapter,
};

export function getAdapter(type: AdapterType): SourceAdapter {
  return REGISTRY[type];
}

/** "https://www.Reddit.com/r/x" → "reddit.com" for Tavily include/exclude. */
function normDomain(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

/**
 * Stage 2–3 of the pipeline: plan queries for every selected source, fetch in
 * parallel, and return a deduped pool of opinion units. Failures in one source
 * never sink the run (Promise.allSettled).
 */
export async function gather(
  target: Target,
  category: Category,
  selectedSourceIds: string[],
  opts: { perSourceCap?: number; totalCap?: number; search?: PlanOptions } = {},
): Promise<OpinionUnit[]> {
  const perSourceCap = opts.perSourceCap ?? 40;
  const totalCap = opts.totalCap ?? 200;

  const selected = SOURCES.filter((s) => selectedSourceIds.includes(s.id));

  const includeSites = (opts.search?.includeSites ?? []).map(normDomain).filter(Boolean);
  const excludeSites = (opts.search?.excludeSites ?? []).map(normDomain).filter(Boolean);

  // Open web = "everything else": exclude every domain claimed by another
  // selected source (Reddit stays Reddit, etc.) plus the user's exclude list.
  const claimedDomains = selected
    .filter((s) => !s.openWeb)
    .flatMap((s) => s.domains ?? []);
  const openWebExclude = [...new Set([...claimedDomains, ...excludeSites])];

  const fieldTerms = opts.search?.fieldTerms ?? [];

  const jobs = selected.flatMap((source: SourceDef) => {
    const adapter = getAdapter(source.adapter);
    if (!adapter.supports(category)) return [];
    const base = adapter.plan(target, category, source, opts.search);
    // "target + field" variants for under-covered fields (Query.text works for
    // every adapter, so no per-adapter change needed).
    const queries = [...base];
    for (const q of base) {
      for (const term of fieldTerms) {
        queries.push({ ...q, text: `${q.text} ${term}`, limit: 6 });
      }
    }
    if (source.openWeb && openWebExclude.length) {
      for (const q of queries) q.excludeDomains = openWebExclude;
    }
    return queries.map((q) => adapter.fetch(q));
  });

  // Specific included sites run as their own search (Tavily include_domains is a
  // separate mode): their own snippets ⇒ more sourceCount ⇒ more weight.
  if (includeSites.length) {
    jobs.push(
      webAdapter.fetch({
        text: target.name,
        includeDomains: includeSites,
        limit: opts.search?.maxResults,
        startDate: opts.search?.startDate,
        endDate: opts.search?.endDate,
      }),
    );
  }

  const settled = await Promise.allSettled(jobs);
  const seen = new Set<string>();
  const pool: OpinionUnit[] = [];
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const u of r.value.slice(0, perSourceCap)) {
      const key = `${u.sourceUrl}::${u.snippet.slice(0, 80)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push(u);
      if (pool.length >= totalCap) return pool;
    }
  }
  return pool;
}
