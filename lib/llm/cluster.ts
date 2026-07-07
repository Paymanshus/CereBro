import { getLLM } from "@/lib/llm";
import type { LLMNotice } from "@/lib/llm/provider";
import { clusterSchema } from "@/lib/llm/schemas";
import type { Claim, FieldDef, OpinionUnit, SourceRef } from "@/lib/types";

const SYSTEM = `You are CereBro's claim extractor. You read raw public opinions about a target and turn them into a deduplicated set of distinct claims.

Rules:
- Cluster opinions that make the SAME point into ONE claim (e.g. five people saying the battery is great = one claim). List every supporting opinion index.
- Assign each claim to the single best-fitting field by its key. If none fit, use "other".
- polarity is "pro" if the claim reflects positively on the target for that field, "con" if negatively.
- canonicalText must be a short, neutral paraphrase — not a quote, no marketing, no emoji.
- Do not invent claims. Only use what the opinions actually say.`;

const CHUNK = 60; // units per LLM call — keeps the batch (and cost) bounded

function fieldList(fields: FieldDef[]): string {
  return fields
    .map((f) => `- ${f.key}: ${f.label}`)
    .concat("- other: anything that fits no field above")
    .join("\n");
}

async function clusterChunk(
  units: OpinionUnit[],
  fields: FieldDef[],
  offset: number,
  onNotice?: (n: LLMNotice) => void,
): Promise<Claim[]> {
  const prompt = `Fields:\n${fieldList(fields)}\n\nOpinions (index: text):\n${units
    .map((u, i) => `${offset + i}: [${u.sourceName ?? "web"}] ${u.snippet}`)
    .join("\n")}`;

  const out = await getLLM().structured({
    role: "fast",
    system: SYSTEM,
    prompt,
    schema: clusterSchema,
    schemaName: "claims",
    description: "Emit the deduplicated, field-tagged claims.",
    maxTokens: 8192,
    onNotice,
  });

  return out.claims.map((c, idx) => {
    const refs: SourceRef[] = c.supporting
      .map((i) => units[i - offset])
      .filter(Boolean)
      .map((u) => ({
        url: u.sourceUrl,
        snippet: u.snippet,
        sourceName: u.sourceName,
        author: u.author,
        ts: u.ts,
      }));
    const distinct = new Set(refs.map((r) => r.url)).size;
    return {
      id: `${offset}-${idx}`,
      field: c.field,
      polarity: c.polarity,
      canonicalText: c.canonicalText,
      sourceCount: Math.max(1, distinct),
      sourceRefs: refs,
    } satisfies Claim;
  });
}

/** Normalize for cross-chunk merge of identical claims. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Stage 5–6: cluster the raw opinion pool into deduped, field-tagged, weighted
 * claims. Chunks large pools and merges claims that recur across chunks so the
 * source count (and thus the default weight) stays accurate.
 */
export async function clusterAndTag(
  units: OpinionUnit[],
  fields: FieldDef[],
  onNotice?: (n: LLMNotice) => void,
): Promise<Claim[]> {
  // Fire the chunks in parallel; the per-model rate limiter paces them to the
  // allowed RPM, so this is "as parallel as the quota permits."
  const offsets: number[] = [];
  for (let i = 0; i < units.length; i += CHUNK) offsets.push(i);
  const chunks = await Promise.all(
    offsets.map((i) =>
      clusterChunk(units.slice(i, i + CHUNK), fields, i, onNotice),
    ),
  );

  const merged = new Map<string, Claim>();
  for (const claim of chunks.flat()) {
    const key = `${claim.field}|${claim.polarity}|${norm(claim.canonicalText)}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, claim);
      continue;
    }
    const urls = new Map<string, SourceRef>();
    [...existing.sourceRefs, ...claim.sourceRefs].forEach((r) =>
      urls.set(r.url, r),
    );
    existing.sourceRefs = [...urls.values()];
    existing.sourceCount = urls.size;
  }
  return [...merged.values()];
}
