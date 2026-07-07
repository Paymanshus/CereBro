import type { Category, OpinionUnit, Target } from "@/lib/types";
import type { AdapterType, SourceDef } from "@/lib/sources";

/** A concrete search to run against one source. */
export interface Query {
  text: string;
  /** Adapter-specific hint from SourceDef.query (subreddit, site: filter…). */
  hint?: string;
  limit?: number;
  /** Date bounds (YYYY-MM-DD) — honored by date-aware sources (web/Tavily). */
  startDate?: string;
  endDate?: string;
  /** Scope a web search to these domains (site-scoped sources). */
  includeDomains?: string[];
  /** Carve these domains out (open web = everything except other sources). */
  excludeDomains?: string[];
}

/** Run-level search options threaded into planning (from the UI's advanced panel). */
export interface PlanOptions {
  startDate?: string;
  endDate?: string;
  maxResults?: number;
  /** Extra sites to search on their own (include_domains) — emergent extra weight. */
  includeSites?: string[];
  /** Sites to carve out of the open-web search (exclude_domains) — 0 weight. */
  excludeSites?: string[];
  /** Append each term to every query ("target + field") — adaptive coverage top-up. */
  fieldTerms?: string[];
}

/**
 * The scale lever: every source speaks this interface, so the pipeline never
 * knows whether opinions came from HN, Reddit, a paid search API, or the open
 * web. New sources = new adapters, nothing else changes.
 */
export interface SourceAdapter {
  type: AdapterType;
  /** Can this adapter meaningfully cover the given category? */
  supports(category: Category): boolean;
  /** Turn a target + selected source into concrete queries. */
  plan(
    target: Target,
    category: Category,
    source: SourceDef,
    opts?: PlanOptions,
  ): Query[];
  /** Execute one query and return atomic opinion units with provenance. */
  fetch(query: Query): Promise<OpinionUnit[]>;
}
