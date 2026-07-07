import { getCategory } from "@/lib/categories";
import type { Claim, Polarity, Run, SourceRef } from "@/lib/types";

/**
 * A believable sample run so the UI renders real-looking structure before the
 * live pipeline is wired. Swapped for DB-backed runs once persistence lands.
 */

const SOURCE_NAMES = [
  "r/nvidia",
  "Hacker News",
  "r/buildapc",
  "TechPowerUp",
  "LTT Forum",
  "r/hardware",
  "Reddit",
];

const ECHO = [
  "seeing the same thing on my end, can confirm",
  "yeah this matches my experience exactly",
  "came here to say this, +1",
  "multiple people in the thread reported the same",
  "can vouch, ran into it too",
  "exactly what I found in testing",
];

function refs(field: string, polarity: Polarity, n: number): SourceRef[] {
  return Array.from({ length: n }, (_, i) => ({
    url: `https://example.com/${field}/${polarity}/${i}`,
    sourceName: SOURCE_NAMES[(i + field.length) % SOURCE_NAMES.length],
    // refs[0]'s snippet is overwritten with the real quote in claim(); the rest
    // are plausible corroborations so the demo carousel reads like a real run.
    snippet: ECHO[(i + field.length) % ECHO.length],
  }));
}

let counter = 0;
function claim(
  field: string,
  polarity: Polarity,
  canonicalText: string,
  sourceCount: number,
  snippet: string,
): Claim {
  return {
    id: `c${++counter}`,
    field,
    polarity,
    canonicalText,
    sourceCount,
    sourceRefs: refs(field, polarity, sourceCount).map((r, i) =>
      i === 0 ? { ...r, snippet } : r,
    ),
  };
}

const claims: Claim[] = [
  claim("performance", "pro", "Strong 1440p raster, trades blows with the 4080", 7, "honestly shocked, it's basically a 4080 at 1440p in everything I throw at it"),
  claim("performance", "con", "Falls behind once heavy path tracing is on", 3, "path tracing in Cyberpunk tanks it, the gap to the 4080 opens right up"),
  claim("value", "pro", "Good price-to-performance at MSRP", 4, "at MSRP the perf/dollar is genuinely the best this gen"),
  claim("value", "con", "Scalper pricing wrecks the real-world value", 6, "good luck finding one at MSRP, every listing is +30%"),
  claim("thermals", "pro", "Cool and quiet on triple-fan partner cards", 5, "my ASUS model never breaks 65C and I can't hear it"),
  claim("thermals", "con", "Founders card throttles in small cases", 2, "in my SFF build the FE hits thermal limits and downclocks"),
  claim("drivers", "con", "Launch drivers caused black-screen crashes", 5, "black screens every few hours until I rolled back the driver"),
  claim("drivers", "pro", "Recent driver updates fixed most stability bugs", 3, "the 566 branch fixed the crashing for me, rock solid since"),
  claim("efficiency", "pro", "Lower power draw than last gen for the same work", 4, "pulling ~40W less than my old card for the same frames"),
  claim("efficiency", "con", "Transient spikes trip weaker PSUs", 2, "tripped my 650W unit on spikes, needed a beefier PSU"),
];

const category = getCategory("gpu")!;

export const SEED_RUN: Run = {
  id: "demo",
  target: { id: "rtx-5070-ti", name: "RTX 5070 Ti", categoryId: "gpu" },
  fields: category.canonicalFields,
  claims,
  biasProfile: "hardware bench",
  status: "done",
  createdAt: "2026-06-22T18:30:00.000Z",
  summary: {
    synthesized: true,
    narrative:
      "A strong 1440p card whose reputation is dragged down less by silicon than by its launch: pricing and early drivers dominate the complaints, while raw performance and efficiency are widely praised. Sentiment improves sharply for buyers who waited out the driver fixes and found one near MSRP.",
    rubric: [
      { field: "performance", score: 8, rationale: "Consensus 4080-class raster at 1440p; only path tracing pulls it down." },
      { field: "value", score: 5, rationale: "Excellent at MSRP, poor at street prices — verdict hinges entirely on what you pay." },
      { field: "thermals", score: 7, rationale: "Quiet partner cards; only the FE struggles in small cases." },
      { field: "drivers", score: 4, rationale: "Rough launch, now largely resolved — recency of the buyer matters." },
      { field: "efficiency", score: 7, rationale: "Real generational efficiency gain, minus transient-spike PSU caveats." },
    ],
  },
};

export function getRun(id: string): Run | undefined {
  return id === "demo" || id === SEED_RUN.target.id ? SEED_RUN : undefined;
}
