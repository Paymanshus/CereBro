import { describe, expect, it, vi } from "vitest";
import { executeRead, type Deps, type RunInput } from "@/lib/pipeline/run";
import type {
  Category,
  Claim,
  OpinionUnit,
  RubricSummary,
  RunStatus,
  Target,
} from "@/lib/types";

const category: Category = {
  id: "gpu",
  name: "GPU",
  canonicalFields: [
    { key: "performance", label: "Performance", canonical: true },
    { key: "value", label: "Value", canonical: true },
  ],
};

const target: Target = { id: "t1", name: "RTX 5070 Ti", categoryId: "gpu" };

const input: RunInput = {
  target,
  category,
  fields: category.canonicalFields,
  sourceIds: ["hn", "reddit"],
};

const units: OpinionUnit[] = [
  { snippet: "blazing fast in games", sourceUrl: "https://x/1", sourceName: "HN" },
  { snippet: "overpriced for what it is", sourceUrl: "https://x/2", sourceName: "r/buildapc" },
];

const claims: Claim[] = [
  {
    id: "c1",
    field: "performance",
    polarity: "pro",
    canonicalText: "Fast in games",
    sourceCount: 3,
    sourceRefs: [{ url: "https://x/1", snippet: "blazing fast in games" }],
  },
  {
    id: "c2",
    field: "value",
    polarity: "con",
    canonicalText: "Overpriced",
    sourceCount: 2,
    sourceRefs: [{ url: "https://x/2", snippet: "overpriced for what it is" }],
  },
];

const summary: RubricSummary = {
  synthesized: true,
  narrative: "Strong performer, priced at a premium.",
  rubric: [{ field: "performance", score: 8, rationale: "consistently praised" }],
};

function mockDeps(over: Partial<Deps> = {}): Deps {
  return {
    gather: vi.fn(async () => units),
    cluster: vi.fn(async () => claims),
    synth: vi.fn(async () => summary),
    ...over,
  };
}

describe("executeRead orchestration", () => {
  it("runs the stages in order and emits a status per stage", async () => {
    const seen: RunStatus[] = [];
    const deps = mockDeps();

    const result = await executeRead(input, (e) => seen.push(e.status), deps);

    // Collapse repeats (adaptive coverage can emit "gathering" twice).
    expect([...new Set(seen)]).toEqual([
      "planning",
      "gathering",
      "clustering",
      "tagging",
      "scoring",
      "synthesizing",
      "done",
    ]);
    expect(deps.gather).toHaveBeenCalledWith(
      target,
      category,
      ["hn", "reddit"],
      undefined,
    );
    expect(deps.cluster).toHaveBeenCalledWith(
      units,
      category.canonicalFields,
      expect.any(Function),
    );
    expect(result.claims).toHaveLength(2);
  });

  it("produces deterministic scores from the clustered claims", async () => {
    const result = await executeRead(input, undefined, mockDeps());

    const perf = result.fieldScores.find((f) => f.field === "performance")!;
    const value = result.fieldScores.find((f) => f.field === "value")!;
    expect(perf.score).toBeGreaterThan(5); // pure pro → positive, not maxed
    expect(value.score).toBeLessThan(5); // pure con → negative, not zeroed
    expect(perf.score).toBeGreaterThan(value.score);
    expect(result.summary).toEqual(summary);
  });

  it("keeps counted scores when synthesis fails (best-effort)", async () => {
    const deps = mockDeps({
      synth: vi.fn(async () => {
        throw new Error("no ANTHROPIC_API_KEY");
      }),
    });

    const result = await executeRead(input, undefined, deps);

    expect(result.summary).toBeUndefined();
    expect(result.fieldScores).toHaveLength(2);
    expect(result.claims).toHaveLength(2);
  });
});
