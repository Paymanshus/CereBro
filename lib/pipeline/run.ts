import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gather as defaultGather } from "@/lib/adapters";
import type { PlanOptions } from "@/lib/adapters/types";
import { clusterAndTag as defaultCluster } from "@/lib/llm/cluster";
import { synthesize as defaultSynth } from "@/lib/llm/synthesize";
import { scoreRun } from "@/lib/scoring";
import type {
  Category,
  Claim,
  FieldDef,
  OpinionUnit,
  RubricSummary,
  RunResult,
  RunStatus,
  Target,
} from "@/lib/types";

export interface RunInput {
  target: Target;
  category: Category;
  fields: FieldDef[]; // canonical core + custom extras
  sourceIds: string[];
  biasProfile?: string;
  /** Advanced search options (date range) from the UI. */
  searchOptions?: PlanOptions;
  /** When set, write each stage's artifacts here (the store points it at logs/runs/<id>). */
  logDir?: string;
}

const MIN_FIELD_HITS = 3; // a field with fewer keyword hits gets a top-up search
const MAX_AUGMENT_FIELDS = 5; // cap the extra searches per run

/** Cheap, zero-LLM keyword coverage: how many units mention this field. */
function fieldCoverage(units: OpinionUnit[], field: FieldDef): number {
  const toks = field.label
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4);
  if (!toks.length) toks.push(field.key.toLowerCase());
  let n = 0;
  for (const u of units) {
    const s = u.snippet.toLowerCase();
    if (toks.some((t) => s.includes(t))) n++;
  }
  return n;
}

function dedupeUnits(units: OpinionUnit[]): OpinionUnit[] {
  const seen = new Set<string>();
  const out: OpinionUnit[] = [];
  for (const u of units) {
    const key = `${u.sourceUrl}::${u.snippet.slice(0, 80)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(u);
  }
  return out;
}

/** Dump one stage artifact to the run's log folder. No-op without a logDir. */
function logStage(dir: string | undefined, name: string, data: unknown): void {
  if (!dir) return;
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), JSON.stringify(data, null, 2));
  } catch {
    // logging is best-effort; never let it break a run
  }
}

export type ProgressFn = (e: { status: RunStatus; note?: string }) => void;

type Notice = (n: { message: string }) => void;

/** Stage functions are injectable so the orchestration is testable offline. */
export interface Deps {
  gather: (
    t: Target,
    c: Category,
    ids: string[],
    search?: PlanOptions,
  ) => Promise<OpinionUnit[]>;
  cluster: (
    u: OpinionUnit[],
    f: FieldDef[],
    onNotice?: Notice,
  ) => Promise<Claim[]>;
  synth: (
    t: Target,
    fs: RunResult["fieldScores"],
    top: Claim[],
    onNotice?: Notice,
  ) => Promise<RubricSummary>;
}

const realDeps: Deps = {
  gather: (t, c, ids, search) => defaultGather(t, c, ids, { search }),
  cluster: defaultCluster,
  synth: defaultSynth,
};

/**
 * The whole single-target pipeline, end to end. LLM work happens in `cluster`
 * and `synth`; everything between (scoring) is deterministic. Emits a status
 * per stage so the signal-on-wire UI can follow along.
 */
export async function executeRead(
  input: RunInput,
  onProgress: ProgressFn = () => {},
  deps: Deps = realDeps,
): Promise<RunResult> {
  const { target, category, fields, sourceIds, logDir } = input;

  onProgress({ status: "planning" });
  // plan + links: the search plan (target, category, fields, sources, filters)
  logStage(logDir, "00-plan.json", {
    target,
    category: category.id,
    fields,
    sourceIds,
    searchOptions: input.searchOptions,
    biasProfile: input.biasProfile,
    startedAt: new Date().toISOString(),
  });

  onProgress({ status: "gathering" });
  let units = await deps.gather(target, category, sourceIds, input.searchOptions);

  // Adaptive: fields the target-only pass barely covered get a "target + field"
  // top-up search, so a niche dimension isn't scored off a single stray source.
  const thin = fields
    .filter((f) => fieldCoverage(units, f) < MIN_FIELD_HITS)
    .slice(0, MAX_AUGMENT_FIELDS);
  if (thin.length) {
    onProgress({ status: "gathering", note: `+${thin.length} field searches` });
    const more = await deps.gather(target, category, sourceIds, {
      ...input.searchOptions,
      fieldTerms: thin.map((f) => f.label),
    });
    units = dedupeUnits([...units, ...more]);
  }
  // opinions: the raw gathered units
  logStage(logDir, "01-opinions.json", {
    count: units.length,
    augmentedFields: thin.map((f) => f.label),
    units,
  });

  onProgress({ status: "clustering", note: `${units.length} opinions` });
  onProgress({ status: "tagging" });
  const claims = await deps.cluster(units, fields, (n) =>
    onProgress({ status: "tagging", note: n.message }),
  );
  // cluster + tag: deduped, field-tagged, weighted claims
  logStage(logDir, "02-claims.json", { count: claims.length, claims });

  onProgress({ status: "scoring", note: `${claims.length} claims` });
  const scored = scoreRun(claims, fields);
  logStage(logDir, "03-scores.json", {
    overall: scored.overall,
    overallConfidence: scored.overallConfidence,
    fieldScores: scored.fieldScores,
  });

  onProgress({ status: "synthesizing" });
  let summary: RubricSummary | undefined;
  try {
    summary = await deps.synth(
      target,
      scored.fieldScores,
      [...scored.topPros, ...scored.topCons],
      (n) => onProgress({ status: "synthesizing", note: n.message }),
    );
  } catch (e) {
    summary = undefined; // synthesis is best-effort; counted scores still stand
    logStage(logDir, "04-synth-error.json", {
      error: e instanceof Error ? e.message : String(e),
    });
  }
  if (summary) logStage(logDir, "04-synth.json", summary);

  onProgress({ status: "done" });
  const result = { ...scored, claims, summary };
  logStage(logDir, "run.json", { target: target.name, ...result });
  return result;
}
