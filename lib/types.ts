/**
 * CereBro core domain types — the shared schema every layer speaks.
 * Kept framework-free so adapters, the pipeline, scoring, and the UI all agree.
 */

export type Polarity = "pro" | "con";

/** A dimension a category is judged on. Canonical fields are shared across all
 *  targets in a category (so they always compare); custom fields are per-run. */
export interface FieldDef {
  key: string; // stable id, e.g. "battery_life"
  label: string; // human label, e.g. "Battery life"
  description?: string;
  canonical?: boolean; // true = part of the category's shared core
}

export interface Category {
  id: string;
  name: string;
  canonicalFields: FieldDef[];
}

export interface Target {
  id: string;
  name: string;
  categoryId: string;
  metadata?: Record<string, unknown>;
}

/** The atomic unit an adapter returns: one person's opinion with provenance. */
export interface OpinionUnit {
  snippet: string; // smallest faithful quote
  sourceUrl: string;
  sourceName?: string; // e.g. "Hacker News", "r/LocalLLaMA"
  author?: string;
  ts?: string; // ISO timestamp if known
}

export interface SourceRef {
  url: string;
  snippet: string;
  sourceName?: string;
  author?: string;
  ts?: string;
}

/**
 * A clustered claim: many opinion units expressing the same point, deduped.
 * `sourceCount` (distinct supporting sources) is the default weight — a pro
 * said by 5 sources weighs 5x one said once.
 */
export interface Claim {
  id: string;
  field: string; // FieldDef.key this claim speaks to
  polarity: Polarity;
  canonicalText: string; // the normalized claim, e.g. "Runs hot under load"
  sourceCount: number;
  sourceRefs: SourceRef[];
  /** User override of weight; when undefined, scoring derives it. */
  weightOverride?: number;
  /** User can exclude a claim from scoring without deleting it. */
  excluded?: boolean;
}

export interface FieldScore {
  field: string;
  label: string;
  score: number; // 0..10, net-signed around neutral 5 (see lib/scoring.ts)
  net: number; // proW - conW (can be negative)
  proWeight: number;
  conWeight: number;
  sourceCount: number; // total distinct sources touching this field
  confidence: number; // 0..1 coverage signal
  hasData: boolean; // false = no claims; score is a placeholder, skip it
  canonical: boolean;
}

/** The LLM rubric layer — kept separate and clearly labeled `synthesized`. */
export interface RubricSummary {
  synthesized: true;
  narrative: string;
  rubric: { field: string; score: number; rationale: string }[];
}

export interface ScoredResult {
  fieldScores: FieldScore[];
  overall: number; // 0..10, field-weighted aggregate
  overallConfidence: number; // 0..1
  topPros: Claim[];
  topCons: Claim[];
}

/** The full persisted snapshot of one research run. */
export interface RunResult extends ScoredResult {
  claims: Claim[];
  summary?: RubricSummary;
}

/** A persisted research snapshot, schema-aligned with the `runs` table. */
export interface Run {
  id: string;
  target: Target;
  fields: FieldDef[]; // canonical core + any custom extras for this run
  claims: Claim[];
  summary?: RubricSummary;
  biasProfile?: string;
  status: RunStatus;
  createdAt: string;
  parentRunIds?: string[];
}

export type RunStatus =
  | "queued"
  | "planning"
  | "gathering"
  | "extracting"
  | "clustering"
  | "tagging"
  | "scoring"
  | "synthesizing"
  | "done"
  | "error";
