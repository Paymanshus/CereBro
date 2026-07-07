/**
 * CereBro scoring — pure, deterministic, zero LLM calls.
 *
 * This is what makes re-weighting and comparison instant and free. Every number
 * a user sees comes out of here; editing a weight just re-runs it.
 *
 * Model (net-signed, evidence-aware — not a ratio):
 *   Each pro pushes a field UP by its weight, each con DOWN by its weight.
 *     net = ΣproWeight − ΣconWeight
 *   Map to 0–10 around a neutral 5 with a saturating curve so it can't be gamed:
 *     score = 5 + 5·tanh(net / K) · shrink
 *   `shrink = total / (total + SHRINK)` pulls thin evidence toward neutral, so
 *   a lone con reads ~4.7 (not 0) and a lone pro ~5.3 (not 10). A field with no
 *   claims has no score (`hasData: false`) and is left out of the overall.
 *
 * Two different weights, deliberately separated:
 *   - source-count weight lives INSIDE a field (a claim by 8 sources > by 1),
 *   - field-importance weight (`fieldWeights`) applies ONLY to the overall.
 */
import type {
  Claim,
  FieldDef,
  FieldScore,
  ScoredResult,
} from "@/lib/types";

export type WeightMode = "frequency" | "flat";

export interface ScoreConfig {
  /** frequency (default): weight = #sources. flat: every claim weighs 1. */
  weightMode?: WeightMode;
  /** Per-field IMPORTANCE multiplier for the overall aggregate. Default 1 each. */
  fieldWeights?: Record<string, number>;
  /** How many distinct sources a field needs to read "fully covered". */
  confidenceTarget?: number;
  /** N of pros/cons to surface as the headline lists. */
  topN?: number;
}

const NEUTRAL = 5; // midpoint for a genuinely balanced (or no-signal) field
const K = 4; // tanh sensitivity: net≈4 → ~8.8, net≈8 → ~9.8 (before shrink)
const SHRINK = 3; // evidence needed before a field can reach its full displacement

/** Effective weight of a single claim under the current config. */
export function claimWeight(claim: Claim, mode: WeightMode): number {
  if (claim.excluded) return 0;
  if (typeof claim.weightOverride === "number") return claim.weightOverride;
  return mode === "flat" ? 1 : Math.max(1, claim.sourceCount);
}

/** Distinct supporting sources (by url) across a set of claims. */
function distinctSources(claims: Claim[]): number {
  const urls = new Set<string>();
  for (const c of claims) {
    if (c.excluded) continue;
    for (const r of c.sourceRefs) urls.add(r.url);
  }
  return urls.size;
}

/** Coverage confidence in [0,1]: more (and more diverse) sources => higher. */
export function confidenceFor(claims: Claim[], target: number): number {
  const total = distinctSources(claims);
  if (total === 0) return 0;
  const base = 1 - Math.exp(-total / Math.max(1, target));
  const names = new Set(
    claims.flatMap((c) => c.sourceRefs.map((r) => r.sourceName ?? r.url)),
  );
  const diversity = names.size >= 2 ? 1 : 0.7; // single-source claims are shakier
  return Math.min(1, base * diversity);
}

/** Map a net (pro − con) weight to a 0–10 score, shrinking thin evidence. */
export function scoreFromWeights(proWeight: number, conWeight: number): number {
  const total = proWeight + conWeight;
  if (total <= 0) return NEUTRAL;
  const net = proWeight - conWeight;
  const displacement = 5 * Math.tanh(net / K);
  const shrink = total / (total + SHRINK);
  const score = NEUTRAL + displacement * shrink;
  return Math.min(10, Math.max(0, score));
}

/** Score one field from its claims. */
export function scoreField(
  def: Pick<FieldDef, "key" | "label" | "canonical">,
  claims: Claim[],
  config: Required<Pick<ScoreConfig, "weightMode" | "confidenceTarget">>,
): FieldScore {
  const inField = claims.filter((c) => c.field === def.key);
  let proWeight = 0;
  let conWeight = 0;
  for (const c of inField) {
    const w = claimWeight(c, config.weightMode);
    if (c.polarity === "pro") proWeight += w;
    else conWeight += w;
  }
  const hasData = proWeight + conWeight > 0;
  return {
    field: def.key,
    label: def.label,
    score: scoreFromWeights(proWeight, conWeight),
    net: proWeight - conWeight,
    proWeight,
    conWeight,
    sourceCount: distinctSources(inField),
    confidence: confidenceFor(inField, config.confidenceTarget),
    hasData,
    canonical: Boolean(def.canonical),
  };
}

/** Full run scoring: per-field scores, importance-weighted overall, headlines. */
export function scoreRun(
  claims: Claim[],
  fields: FieldDef[],
  config: ScoreConfig = {},
): ScoredResult {
  const weightMode = config.weightMode ?? "frequency";
  const confidenceTarget = config.confidenceTarget ?? 6;
  const fieldWeights = config.fieldWeights ?? {};
  const topN = config.topN ?? 6;

  const fieldScores = fields.map((f) =>
    scoreField(f, claims, { weightMode, confidenceTarget }),
  );

  // Overall: importance-weighted average over fields that actually have data,
  // so empty fields never dilute the verdict toward a fake neutral.
  let wSum = 0;
  let sSum = 0;
  let cSum = 0;
  for (const fs of fieldScores) {
    if (!fs.hasData) continue;
    const w = fieldWeights[fs.field] ?? 1;
    if (w <= 0) continue;
    wSum += w;
    sSum += w * fs.score;
    cSum += w * fs.confidence;
  }
  const overall = wSum > 0 ? sSum / wSum : NEUTRAL;
  const overallConfidence = wSum > 0 ? cSum / wSum : 0;

  const active = claims.filter((c) => !c.excluded);
  const byWeight = (a: Claim, b: Claim) =>
    claimWeight(b, weightMode) - claimWeight(a, weightMode);
  const topPros = active
    .filter((c) => c.polarity === "pro")
    .sort(byWeight)
    .slice(0, topN);
  const topCons = active
    .filter((c) => c.polarity === "con")
    .sort(byWeight)
    .slice(0, topN);

  return { fieldScores, overall, overallConfidence, topPros, topCons };
}
