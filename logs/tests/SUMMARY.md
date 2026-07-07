# Live test — "Claude Opus 4.8"

Run: `npm run test:live` (tests/live/pipeline.live.test.ts). One real end-to-end
read using the production code paths, sources `["reddit", "web"]`. Each run spends
a few Gemini requests + a couple Tavily searches, so re-run sparingly.

## Latest run (2026-06-24)

Ran on the configured default `gemini-3.5-flash` (no override) to exercise the
auto-fallback.

| Stage | Result |
|---|---|
| 01 · gather | 9 units. **Source delineation held**: `reddit.com ×4` (from the Reddit source's Tavily fallback — Reddit JSON was blocked here), and Open web returned anthropic.com / x.com / platform.claude.com / openrouter.ai / simonwillison.net — **no reddit.com** (excluded). ✅ |
| 02 · cluster (Gemini) | 10 claims. **Model fallback fired**: `gemini-3.5-flash hit rate limit/overload — switched to gemini-2.5-flash`. ✅ |
| 03 · score | overall **7.7** with per-field confidence. ✅ |
| 04 · synthesize (Gemini) | succeeded — narrative + rubric. ✅ |

What this confirms:
- **Reddit source = Reddit only**; Reddit JSON outage transparently falls back to
  Tavily `include_domains: ["reddit.com"]`.
- **Open web = everything except the other selected sources** (reddit.com carved
  out via `exclude_domains`).
- **Rate-limit handling**: primary model retried, then switched to the next model
  in the chain; the switch is captured as a notice (shown as a footnote in the
  live run view, details in the console log).

## Reading the logs

- `00-run.json` — combined snapshot (`unitsBySource`, `modelFallbacks`, scores, summary)
- `01-units.json` — raw opinion units + per-source breakdown
- `02-claims.json` — Gemini-clustered, field-tagged claims
- `03-scores.json` — deterministic field scores
- `04-summary.json` — synthesized rubric (or the error, if synth failed)
- `run-console.log` — vitest console output (includes `[llm:gemini] … falling back…`)

## Notes

- Gemini free-tier daily caps are tight; a 429 mentioning "per day" makes the
  provider switch models immediately rather than retrying. Switch providers
  (`LLM_PROVIDER=openrouter`) to sidestep entirely.
