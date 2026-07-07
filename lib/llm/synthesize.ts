import { getLLM } from "@/lib/llm";
import type { LLMNotice } from "@/lib/llm/provider";
import { synthSchema } from "@/lib/llm/schemas";
import type { Claim, FieldScore, RubricSummary, Target } from "@/lib/types";

const SYSTEM = `You are CereBro's analyst. You write a short, honest summary on top of already-computed sentiment scores.

Rules:
- You are given counted field scores (0-10) derived from weighted pros/cons, plus the heaviest claims. Explain the verdict; do not recompute it.
- Be candid about what drives sentiment and where coverage is thin. No marketing tone, no hedging filler, no emoji.
- Your rubric scores may differ slightly from the counted scores where the evidence warrants nuance, but stay close. These are clearly labeled as synthesized and never replace the counted numbers.`;

/**
 * Stage 8: the guardrailed rubric layer. Reads the deterministic field scores
 * and top claims, returns a narrative + per-field rationale. Always flagged
 * `synthesized` so the UI keeps it separate from the counted verdict.
 */
export async function synthesize(
  target: Target,
  fieldScores: FieldScore[],
  topClaims: Claim[],
  onNotice?: (n: LLMNotice) => void,
): Promise<RubricSummary> {
  const prompt = `Target: ${target.name}

Counted field scores:
${fieldScores
  .map(
    (f) =>
      `- ${f.label} (${f.field}): ${f.score.toFixed(1)}/10, pro=${f.proWeight} con=${f.conWeight}, coverage=${(f.confidence * 100).toFixed(0)}%`,
  )
  .join("\n")}

Heaviest claims:
${topClaims
  .map((c) => `- [${c.polarity}] ${c.canonicalText} (${c.sourceCount} sources)`)
  .join("\n")}`;

  const out = await getLLM().structured({
    role: "smart",
    system: SYSTEM,
    prompt,
    schema: synthSchema,
    schemaName: "summary",
    description: "Emit the narrative and per-field rubric.",
    maxTokens: 4096,
    onNotice,
  });

  return { synthesized: true, narrative: out.narrative, rubric: out.rubric };
}
