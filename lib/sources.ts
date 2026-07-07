/**
 * Source catalog — the selectable bias surface. Each source names the adapter
 * that knows how to query it (see lib/adapters). `groups` ties a source to the
 * categories it's relevant for, powering category presets in the UI.
 */
export type AdapterType = "web" | "hn" | "reddit";

export interface SourceDef {
  id: string;
  name: string;
  adapter: AdapterType;
  /** Category ids this source is a preset for, or "general" for always-on. */
  groups: string[];
  /** Reddit subreddit hint passed to the reddit adapter. */
  query?: string;
  /**
   * Domains this source represents. Site-scoped web sources search *within*
   * these; every selected source's domains are *excluded* from the open-web
   * source so results stay cleanly delineated.
   */
  domains?: string[];
  /** The catch-all open-web source: everything EXCEPT other selected sources. */
  openWeb?: boolean;
  defaultOn?: boolean;
}

export const SOURCES: SourceDef[] = [
  // General — sensible defaults for any target
  { id: "reddit", name: "Reddit", adapter: "reddit", groups: ["general"], domains: ["reddit.com"], defaultOn: true },
  { id: "hn", name: "Hacker News", adapter: "hn", groups: ["general"], domains: ["news.ycombinator.com"], defaultOn: true },
  { id: "web", name: "Open web", adapter: "web", groups: ["general"], openWeb: true, defaultOn: true },
  { id: "x", name: "X / Twitter", adapter: "web", groups: ["general"], domains: ["x.com", "twitter.com"] },

  // Graphics cards
  { id: "tpu", name: "TechPowerUp", adapter: "web", groups: ["gpu"], domains: ["techpowerup.com"] },
  { id: "ltt", name: "LTT Forum", adapter: "web", groups: ["gpu"], domains: ["linustechtips.com"] },
  { id: "buildapc", name: "r/buildapc", adapter: "reddit", groups: ["gpu"], query: "buildapc", domains: ["reddit.com"] },

  // AI models
  { id: "hf", name: "Hugging Face", adapter: "web", groups: ["model"], domains: ["huggingface.co"] },
  { id: "localllama", name: "r/LocalLLaMA", adapter: "reddit", groups: ["model"], query: "LocalLLaMA", domains: ["reddit.com"] },
  { id: "lmsys", name: "LMArena", adapter: "web", groups: ["model"], domains: ["lmarena.ai"] },
];

export function sourcesForCategory(categoryId: string): {
  general: SourceDef[];
  preset: SourceDef[];
} {
  return {
    general: SOURCES.filter((s) => s.groups.includes("general")),
    preset: SOURCES.filter((s) => s.groups.includes(categoryId)),
  };
}
