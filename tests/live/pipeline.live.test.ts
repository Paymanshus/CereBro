import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gather } from "@/lib/adapters";
import { getCategory } from "@/lib/categories";
import { clusterAndTag } from "@/lib/llm/cluster";
import { synthesize } from "@/lib/llm/synthesize";
import { scoreRun } from "@/lib/scoring";
import type { Target } from "@/lib/types";

// Load .env.local directly. (Next's loader skips .env.local when NODE_ENV is
// "test", which vitest sets — so we read it ourselves.)
function loadEnvLocal(): void {
  try {
    const text = readFileSync(join(process.cwd(), ".env.local"), "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (!m || process.env[m[1]]) continue;
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    /* no .env.local — keys may come from the real environment */
  }
}
loadEnvLocal();

const LOG_DIR = join(process.cwd(), "logs", "tests");
function log(name: string, data: unknown): void {
  mkdirSync(LOG_DIR, { recursive: true });
  writeFileSync(join(LOG_DIR, name), JSON.stringify(data, null, 2) + "\n");
}

const hasGemini = !!process.env.GEMINI_API_KEY;
const hasTavily = !!process.env.TAVILY_API_KEY;

/**
 * One real, minimal end-to-end read of "Claude Opus 4.8": gather a few web
 * opinions (Tavily), cluster + tag them (Gemini), score (deterministic), and
 * synthesize a summary (Gemini). Each stage is written to logs/tests/ so we can
 * eyeball exactly what the model returns. Web-only source keeps the call count
 * low (Gemini free tier is 20 req/day).
 */
describe.runIf(hasGemini && hasTavily)("live · Claude Opus 4.8", () => {
  const category = getCategory("model");
  const target: Target = {
    id: "live",
    name: "Claude Opus 4.8",
    categoryId: "model",
  };

  it("reads end-to-end and logs every stage", async () => {
    if (!category) throw new Error("model category missing");
    const fields = category.canonicalFields;
    const started = new Date().toISOString();
    const notices: { message: string }[] = [];
    const onNotice = (n: { message: string }) => notices.push(n);

    // 1 · gather — Reddit (its own results) + Open web (excludes reddit.com)
    const units = await gather(target, category, ["reddit", "web"], {
      totalCap: 12,
    });
    const bySource = units.reduce<Record<string, number>>((m, u) => {
      m[u.sourceName ?? "?"] = (m[u.sourceName ?? "?"] ?? 0) + 1;
      return m;
    }, {});
    log("01-units.json", {
      target: target.name,
      count: units.length,
      bySource,
      units,
    });
    expect(units.length).toBeGreaterThan(0);

    // 2 · cluster + tag (Gemini, with model-fallback notices)
    const claims = await clusterAndTag(units, fields, onNotice);
    log("02-claims.json", { count: claims.length, claims });
    expect(claims.length).toBeGreaterThan(0);

    // 3 · score (deterministic, no LLM)
    const scored = scoreRun(claims, fields);
    log("03-scores.json", {
      overall: scored.overall,
      overallConfidence: scored.overallConfidence,
      fieldScores: scored.fieldScores,
    });

    // 4 · synthesize (Gemini, best-effort)
    let summary: unknown;
    try {
      summary = await synthesize(
        target,
        scored.fieldScores,
        [...scored.topPros, ...scored.topCons],
        onNotice,
      );
    } catch (e) {
      summary = { error: e instanceof Error ? e.message : String(e) };
    }
    log("04-summary.json", summary);

    // Combined snapshot for a quick read.
    log("00-run.json", {
      target: target.name,
      startedAt: started,
      finishedAt: new Date().toISOString(),
      provider: process.env.LLM_PROVIDER ?? "gemini",
      modelFallbacks: notices.map((n) => n.message),
      counts: { units: units.length, claims: claims.length },
      unitsBySource: bySource,
      overall: scored.overall,
      fieldScores: scored.fieldScores.map((f) => ({
        field: f.field,
        score: f.score,
        pro: f.proWeight,
        con: f.conWeight,
        confidence: f.confidence,
      })),
      summary,
    });

    expect(scored.fieldScores.length).toBeGreaterThan(0);
  });
});
