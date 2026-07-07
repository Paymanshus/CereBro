/**
 * Open-web (Tavily) search config — dev-editable base settings. Per-run options
 * from the UI (date range) override these; everything else is tuned here.
 * See https://docs.tavily.com for the full parameter list.
 */
export interface TavilySearchConfig {
  /** "basic" = fast/cheap, "advanced" = deeper crawl. */
  searchDepth: "basic" | "advanced";
  /** Results per query. */
  maxResults: number;
  /** Optional topic bias. */
  topic?: "general" | "news";
  /** Default date bounds (YYYY-MM-DD); usually left unset and set per-run. */
  startDate?: string;
  endDate?: string;
}

export const tavilyConfig: TavilySearchConfig = {
  searchDepth: "basic",
  maxResults: 5,
};
