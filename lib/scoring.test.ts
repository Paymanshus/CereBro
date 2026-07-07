import { describe, expect, it } from "vitest";
import type { Claim, FieldDef } from "@/lib/types";
import {
  claimWeight,
  confidenceFor,
  scoreField,
  scoreFromWeights,
  scoreRun,
} from "@/lib/scoring";

/** Build a claim whose sourceRefs match its sourceCount (distinct urls/names). */
function makeClaim(p: Partial<Claim> & Pick<Claim, "field" | "polarity">): Claim {
  const sourceCount = p.sourceCount ?? 1;
  const sourceRefs =
    p.sourceRefs ??
    Array.from({ length: sourceCount }, (_, i) => ({
      url: `https://src/${p.id ?? p.polarity}/${i}`,
      snippet: "…",
      sourceName: `site${i}`,
    }));
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    field: p.field,
    polarity: p.polarity,
    canonicalText: p.canonicalText ?? "claim",
    sourceCount,
    sourceRefs,
    weightOverride: p.weightOverride,
    excluded: p.excluded,
  };
}

const fields: FieldDef[] = [
  { key: "perf", label: "Performance", canonical: true },
  { key: "price", label: "Price", canonical: true },
];

describe("claimWeight", () => {
  it("defaults to source count in frequency mode", () => {
    expect(claimWeight(makeClaim({ field: "perf", polarity: "pro", sourceCount: 5 }), "frequency")).toBe(5);
  });
  it("is 1 per claim in flat mode", () => {
    expect(claimWeight(makeClaim({ field: "perf", polarity: "pro", sourceCount: 5 }), "flat")).toBe(1);
  });
  it("honors an explicit override", () => {
    expect(claimWeight(makeClaim({ field: "perf", polarity: "pro", sourceCount: 5, weightOverride: 2 }), "frequency")).toBe(2);
  });
  it("is 0 when excluded", () => {
    expect(claimWeight(makeClaim({ field: "perf", polarity: "pro", sourceCount: 5, excluded: true }), "frequency")).toBe(0);
  });
});

describe("scoreField", () => {
  const cfg = { weightMode: "frequency" as const, confidenceTarget: 6 };

  it("weights pros/cons by source frequency (net-signed)", () => {
    const claims = [
      makeClaim({ field: "perf", polarity: "pro", sourceCount: 5 }),
      makeClaim({ field: "perf", polarity: "con", sourceCount: 1 }),
    ];
    const fs = scoreField(fields[0], claims, cfg);
    expect(fs.proWeight).toBe(5);
    expect(fs.conWeight).toBe(1);
    expect(fs.net).toBe(4);
    expect(fs.hasData).toBe(true);
    // net +4 over 6 evidence → clearly positive, saturating (not a raw ratio)
    expect(fs.score).toBeCloseTo(scoreFromWeights(5, 1), 5);
    expect(fs.score).toBeGreaterThan(7);
    expect(fs.score).toBeLessThan(8);
  });

  it("has no data (and neutral placeholder) with no claims", () => {
    const fs = scoreField(fields[0], [], cfg);
    expect(fs.hasData).toBe(false);
    expect(fs.score).toBe(5);
  });

  it("only counts claims for its own field", () => {
    const claims = [makeClaim({ field: "price", polarity: "pro", sourceCount: 9 })];
    expect(scoreField(fields[0], claims, cfg).proWeight).toBe(0);
  });

  it("flat mode ignores source frequency", () => {
    const claims = [
      makeClaim({ field: "perf", polarity: "pro", sourceCount: 5 }),
      makeClaim({ field: "perf", polarity: "con", sourceCount: 1 }),
    ];
    const fs = scoreField(fields[0], claims, { ...cfg, weightMode: "flat" });
    expect(fs.score).toBe(5); // 1 pro vs 1 con
  });
});

describe("scoreFromWeights (the model)", () => {
  it("no evidence is neutral", () => {
    expect(scoreFromWeights(0, 0)).toBe(5);
  });
  it("balanced is neutral", () => {
    expect(scoreFromWeights(4, 4)).toBe(5);
  });
  it("a lone con stays near neutral, NOT 0", () => {
    const s = scoreFromWeights(0, 1);
    expect(s).toBeGreaterThan(4);
    expect(s).toBeLessThan(5);
  });
  it("a lone pro stays near neutral, NOT 10", () => {
    const s = scoreFromWeights(1, 0);
    expect(s).toBeGreaterThan(5);
    expect(s).toBeLessThan(6);
  });
  it("more one-sided evidence pushes further (volume matters)", () => {
    expect(scoreFromWeights(10, 0)).toBeGreaterThan(scoreFromWeights(2, 0));
    expect(scoreFromWeights(0, 10)).toBeLessThan(scoreFromWeights(0, 2));
  });
  it("saturates within [0,10]", () => {
    expect(scoreFromWeights(1000, 0)).toBeLessThanOrEqual(10);
    expect(scoreFromWeights(0, 1000)).toBeGreaterThanOrEqual(0);
  });
});

describe("confidenceFor", () => {
  it("rises with distinct sources", () => {
    const few = confidenceFor([makeClaim({ field: "perf", polarity: "pro", sourceCount: 1 })], 6);
    const many = confidenceFor([makeClaim({ field: "perf", polarity: "pro", sourceCount: 8 })], 6);
    expect(many).toBeGreaterThan(few);
    expect(many).toBeLessThanOrEqual(1);
  });
  it("is 0 with no sources", () => {
    expect(confidenceFor([], 6)).toBe(0);
  });
  it("penalizes single-source diversity", () => {
    const single = makeClaim({
      field: "perf",
      polarity: "pro",
      sourceRefs: [
        { url: "a", snippet: "x", sourceName: "one" },
        { url: "b", snippet: "x", sourceName: "one" },
      ],
      sourceCount: 2,
    });
    const diverse = makeClaim({
      field: "perf",
      polarity: "pro",
      sourceRefs: [
        { url: "a", snippet: "x", sourceName: "one" },
        { url: "b", snippet: "x", sourceName: "two" },
      ],
      sourceCount: 2,
    });
    expect(confidenceFor([diverse], 6)).toBeGreaterThan(confidenceFor([single], 6));
  });
});

describe("scoreRun", () => {
  const claims: Claim[] = [
    makeClaim({ id: "p1", field: "perf", polarity: "pro", sourceCount: 5 }),
    makeClaim({ id: "p2", field: "perf", polarity: "con", sourceCount: 1 }),
    makeClaim({ id: "p3", field: "price", polarity: "con", sourceCount: 4 }),
    makeClaim({ id: "p4", field: "price", polarity: "pro", sourceCount: 1 }),
  ];

  it("produces a score per field plus an overall", () => {
    const r = scoreRun(claims, fields);
    expect(r.fieldScores).toHaveLength(2);
    const perf = r.fieldScores.find((f) => f.field === "perf")!;
    const price = r.fieldScores.find((f) => f.field === "price")!;
    expect(perf.score).toBeGreaterThan(price.score); // perf mostly praised
    expect(r.overall).toBeCloseTo((perf.score + price.score) / 2, 5);
  });

  it("respects per-field weights in the overall", () => {
    const equal = scoreRun(claims, fields).overall;
    const priceHeavy = scoreRun(claims, fields, { fieldWeights: { perf: 0, price: 1 } }).overall;
    const price = scoreRun(claims, fields).fieldScores.find((f) => f.field === "price")!;
    expect(priceHeavy).toBeCloseTo(price.score, 5);
    expect(priceHeavy).not.toBeCloseTo(equal, 2);
  });

  it("excludes no-data fields from the overall (no fake-neutral dilution)", () => {
    const perfOnly = [
      makeClaim({ field: "perf", polarity: "pro", sourceCount: 6 }),
    ];
    const r = scoreRun(perfOnly, fields);
    const perf = r.fieldScores.find((f) => f.field === "perf")!;
    const price = r.fieldScores.find((f) => f.field === "price")!;
    expect(price.hasData).toBe(false);
    expect(r.overall).toBeCloseTo(perf.score, 5); // price's placeholder ignored
  });

  it("orders headline pros/cons by weight and drops excluded", () => {
    const r = scoreRun(claims, fields);
    expect(r.topPros[0].id).toBe("p1"); // heaviest pro
    const withExcluded = scoreRun(
      claims.map((c) => (c.id === "p1" ? { ...c, excluded: true } : c)),
      fields,
    );
    expect(withExcluded.topPros.find((c) => c.id === "p1")).toBeUndefined();
  });
});
