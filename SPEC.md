# CereBro — Code Spec

How the code is organized and **what each part is responsible for** — not a directory dump. Read
this to find where a change belongs. For *how it looks*, see [DESIGN.md](./DESIGN.md); for the
product decisions and roadmap, see the plan in `~/.claude/plans/`.

Stack: Next.js 16 (App Router, Turbopack) · React 19 · Tailwind v4 (CSS `@theme`, no JS config) ·
Drizzle ORM + postgres-js (Supabase) · Anthropic SDK · Zod · Vitest.

---

## The spine: one shared schema everyone speaks

`lib/types.ts` is the contract for the entire app — `OpinionUnit → Claim → FieldScore →
RubricSummary → RunResult / Run`, plus `RunStatus`. Adapters, the pipeline, scoring, persistence,
and the UI all import these types and nothing else crosses layers. **Change a shape here and the
compiler walks you through every consumer.** Start here.

Data flows one direction through the pipeline:

```
target ─▶ adapters.gather ─▶ OpinionUnit[] ─▶ llm.clusterAndTag ─▶ Claim[]
       ─▶ scoring.scoreRun (deterministic) ─▶ ScoredResult ─▶ llm.synthesize ─▶ RubricSummary
       ─▶ RunResult ─▶ store / UI
```

The hard rule that shapes the whole codebase: **LLMs do language work (cluster, tag, synth);
everything numeric (weighting, scoring, confidence, comparison) is deterministic TypeScript** so
re-weighting and comparison are instant and free, with no model call.

---

## `lib/` — domain logic (framework-free)

| Path | Responsibility |
|---|---|
| `types.ts` | The shared domain schema (above). The one file every layer depends on. |
| `scoring.ts` | **Deterministic scoring, zero LLM.** Net-signed model: `score = 5 + 5·tanh(net/K)·shrink`, `net = ΣproW − ΣconW` (`scoreFromWeights`). Each pro pushes up, each con down, by weight; saturates 0–10; thin evidence shrinks toward neutral; no claims → `hasData:false` (shown "—", left out of overall). Source-count weight lives inside a field; field-**importance** weight (`fieldWeights`) applies only to the overall. Re-runs instantly on user edits. |
| `categories.ts` | Category definitions + canonical field sets (gpu / model / general). `getCategory()`. Canonical fields are what guarantees cross-target comparison later. |
| `sources.ts` | The selectable source catalog (the user's "bias" surface) + `AdapterType` + `sourcesForCategory()` (general vs category-preset grouping). |
| `seed.ts` | A fully-formed demo `Run` (RTX 5070 Ti) so `/runs/demo` renders the result UI with no DB or keys. `getRun(id)`. |
| `utils.ts` | `cn()` class merge and small shared helpers. |

### `lib/adapters/` — the scale lever (source abstraction)
Every source hides behind one `SourceAdapter` interface, so the pipeline never knows where opinions
came from. Adding a source = adding a file here; nothing else changes.

| Path | Responsibility |
|---|---|
| `types.ts` | `SourceAdapter` interface (`type`, `supports`, `plan`, `fetch`) + `Query`. |
| `hn.ts` | Hacker News via the Algolia API. No key. |
| `reddit.ts` | Reddit via public JSON endpoints. No key (polite UA + caps). |
| `web.ts` | Open-web adapter behind a pluggable `SearchProvider`. Site-scoped sources search *within* their `domains` (`include_domains`); the **Open web** source (`openWeb`) gets `exclude_domains` from `gather` so it covers everything *except* the other selected sources. |
| `reddit.ts` | Reddit via public JSON; **falls back to Tavily `include_domains: ["reddit.com"]`** when the JSON endpoint is down/blocked, so a Reddit source always returns Reddit. |
| `types.ts` | `SourceAdapter`, `Query` (date bounds + include/exclude domains), `PlanOptions` (run-level search opts threaded into `plan`). |
| `index.ts` | The `REGISTRY` + `gather()` — open-web exclude list, `include_domains` searches, and **`fieldTerms`** ("target + field" query variants) for adaptive coverage; fetches in parallel (`Promise.allSettled`), dedupes, caps. `executeRead` runs a target-only pass, then re-gathers with `fieldTerms` for fields under `MIN_FIELD_HITS` keyword coverage. Pipeline stage 2–3. |

`lib/search/tavily.ts` — the shared Tavily `/search` client (Bearer auth, include/exclude domains, dates), used by both the web adapter and the Reddit fallback. `lib/search/config.ts` — dev-editable base config (`searchDepth: "basic"`, `maxResults: 5`, optional default date range); the UI advanced panel overrides dates per run.

**Source model:** each source declares the `domains` it owns. A Reddit-type source = Reddit results only. "Open web" = the complement (every other selected source's domains excluded). So selecting Reddit + Open web gives disjoint result sets. The UI also takes free-form **include/exclude site** lists (threaded via `PlanOptions.includeSites/excludeSites`): excluded sites join the open-web `exclude_domains` (0 weight); included sites run as **one extra `include_domains` search** in `gather()` — their own snippets ⇒ more `sourceCount` ⇒ more weight, no scoring-core change. (Tavily `include_domains` is its own mode, hence a separate search.)

**Fields = suggestions:** every category's `canonicalFields` are now *suggestions only* (nothing forced). The UI sends the exact `fields[]` the user picked; `categories.ts` order is `custom` → `general` → `gpu` → `model`.

### `lib/llm/` — provider-agnostic model layer (the only place models are called)
The whole layer hides behind one `structured()` call. Swapping providers touches only `index.ts`.

| Path | Responsibility |
|---|---|
| `provider.ts` | The contract: `LLMProvider.structured({ role, system, prompt, schema, … })`. Roles `fast`/`smart` are intent, not model ids. |
| `index.ts` | `getLLM()` — builds the active provider from `LLM_PROVIDER` (gemini→openrouter→openai→anthropic). Each role gets a **model fallback chain** (Gemini: `gemini-3.5-flash` → `gemini-2.5-flash`); rate limits wired in. The one place provider choice lives. |
| `providers/openai-compat.ts` | One provider for the entire OpenAI-compatible world. `json_schema` output with `json_object` fallback. **Resilience policy:** per-minute 429 / 5xx / timeout → retry the *same* model (backoff); per-*day* 429 → switch model immediately; exhaust retries → next model in the chain. A successful fallback fires `onNotice` (UI footnote + console log). Per-request rate-limit `acquire`, abortable 40s timeout. |
| `providers/anthropic.ts` | Claude via forced `tool_use` (non-OpenAI shape) behind the same interface, with prompt caching. |
| `config.ts` | Dev-editable per-model rate limits (`GEMINI_RATE_LIMITS`; `gemini-3.5-flash` = 5 rpm / 250K tpm / 20 rpd). |
| `rate-limit.ts` | In-memory sliding-window `RateLimiter` (rpm/tpm wait, rpd throw) + `getRateLimiter` cache + `estimateTokens`. Per-process; prod swap is a shared store behind the same `acquire`/`record`. |
| `json-schema.ts` | Zod→JSON-Schema (`toProviderJsonSchema`) + tolerant `extractJson` (handles fences/prose). |
| `schemas.ts` | Zod schemas (`clusterSchema`, `synthSchema`) — the output guardrails. |
| `cluster.ts` | `clusterAndTag(units, fields)` (role `fast`) — dedupes opinions into `Claim[]`, tags field + polarity, maps supporting indices to `SourceRef`s, sets `sourceCount`. Chunked + cross-chunk merge. |
| `synthesize.ts` | `synthesize(...)` (role `smart`) → `RubricSummary` (`synthesized: true`). Best-effort; counted scores stand if it throws. |

### `lib/pipeline/` — orchestration
| Path | Responsibility |
|---|---|
| `run.ts` | `executeRead(input, onProgress, deps)` — the whole single-target pipeline, end to end, emitting a `RunStatus` per stage. Stage fns are **injectable `Deps`** (`gather`/`cluster`/`synth`) so orchestration is unit-testable offline with mocks. |
| `store.ts` | The swappable `JobRunner`. The `RunRecord` map lives on **`globalThis`** (Next bundles the API route and the page separately — a plain module-level map would be two instances, the "no such run" bug). **Write-through to `.runs/<id>.json`** for durability; `getRunRecord` hydrates from disk on a miss; `listRuns()` powers history + recents. `startRun()` returns an id and runs `executeRead` in the background. Prod swap: Postgres behind the same interface. |
| `stages.ts` | `STAGE_DEFS` + `statusToStages(status)` — maps a live `RunStatus` to per-node done/active/pending for the `SignalGraph`. The bridge between pipeline state and the signature UI. |
| `run.test.ts` | Proves orchestration with mocked deps (stage order, deterministic scores, best-effort synth) — no keys needed. |

### `lib/db/` — persistence (schema-ready, Supabase)
| Path | Responsibility |
|---|---|
| `schema.ts` | Drizzle schema for all 9 tables — including deferred ones (`bias_profiles`, `fav_sites`, `parent_run_ids`) so future features (compare/merge/profiles) are purely additive. Dual storage: full-fidelity `runs.result` JSONB **+** flattened `claims`/`field_scores` for cheap cross-run SQL. |
| `index.ts` | Lazy `getDb()` reading `DATABASE_URL` (postgres `prepare:false` for Supabase pooling). |
| `seed.ts` | Seeds `categories` + `sources` from the code constants. |

---

## `app/` — routes & API (App Router)

Pages are thin: they resolve the async `params`/`searchParams`, fetch data, and hand off to a
console component. **No business logic in pages.** Server components by default; `"use client"`
only where there's interaction.

| Path | Responsibility |
|---|---|
| `layout.tsx` | Loads the three fonts (Fraunces, Hanken, self-hosted Departure Mono) into CSS vars; applies `grain`/`vignette` to `<body>`; sets metadata. |
| `globals.css` | **The design tokens** (Tailwind v4 `@theme`) + skeuomorphic helpers (`.plate`/`.well`/`.seam`/`.label`/`.numerals`) + keyframes. Single source for color/type/radius. See DESIGN.md. |
| `page.tsx` | `/` — renders the wordmark-only landing (`SearchConsole`). |
| `research/new/page.tsx` | `/research/new` — renders `NewResearchConsole`, seeded from `?q=` / `?profile=`. |
| `history/page.tsx` | `/history` — lists `listRuns()` newest-first (target, date, overall/status), each row links to its run. |
| `runs/[id]/page.tsx` | `/runs/[id]` — prefers the live store record (→ `LiveRunView` while running, `ResultConsole` when done); falls back to the seed demo (`?progress=1` plays `RunProgress` first). |
| `api/runs/route.ts` | `POST` starts a run — Zod body carries the chosen `fields[]` ({label, canonical}), `sourceIds`, dates, and `includeSites`/`excludeSites`; returns `{ id }`. `GET` returns `listRuns()` (history + recents). |
| `api/runs/[id]/route.ts` | `GET /api/runs/:id` — current `{ status, events, run }`; `run` is non-null only once `done`. The endpoint `LiveRunView` polls. |

---

## `components/` — UI (composed only from primitives)

**`components/ui/` is the skeuomorphic vocabulary** — every screen is built from these so the look
stays consistent. If a screen needs a shape these don't cover, add a primitive here first.

| Path | Responsibility |
|---|---|
| `ui/Plate.tsx` · `ui/Seam.tsx` | Raised labelled panel / engraved separator. |
| `ui/KeyButton.tsx` | Tactile key; `variant="primary"` = phosphor action; press = inset. |
| `ui/Switch.tsx` | Physical rocker toggle (source/bias selection — never a pill). |
| `ui/Gauge.tsx` | Analog VU score dial (deterministic rounding to avoid hydration drift). |
| `ui/MeterChannel.tsx` | Diverging etched pro/con sentiment bar (phosphor vs oxide by weight). |
| `ui/SignalGraph.tsx` | **The signature** — signal-on-wire stage graph; pulse sweeps the active trace. |
| `NeuronField.tsx` | Ambient canvas constellation background; freezes under reduced-motion. |
| `ConsoleHeader.tsx` | Slim top chrome with optional right-side slot. |
| `SearchConsole.tsx` | Landing console — wordmark + search well + progressive disclosure of profiles/recent. |
| `research/NewResearchConsole.tsx` | New-read form: target, category, canonical + custom fields, source switches → `POST /api/runs` → navigates to `/runs/{id}`. |
| `result/LiveRunView.tsx` | Client poller for a live run — drives `SignalGraph` from real events, then hands off to `ResultConsole` when `done`. |
| `result/ResultConsole.tsx` | The interactive result: gauges, diverging meters, claim columns, weight steppers / exclude toggles / frequency↔flat switch that **recompute via `scoring.ts` with zero LLM**, and the demoted synthesized rubric. Clicking a field meter (or a claim's field tag) filters the pros/cons to that field; each claim's snippet is a `SnippetCarousel` over all `sourceRefs` (‹ i/N › + ←/→). |
| `result/RunProgress.tsx` | Self-animating demo progress wrapper for the seeded run. |

---

## Configuration & environment

| What | Where |
|---|---|
| LLM | `LLM_PROVIDER` (gemini default) + its key (`GEMINI_API_KEY` / `OPENROUTER_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`); optional `LLM_MODEL_FAST` / `LLM_MODEL_SMART`. See `.env.example`. |
| Other keys | `TAVILY_API_KEY` (web search — optional; HN+Reddit need none) · `DATABASE_URL` (optional; in-memory runner works without it) |
| Health check | `GET /api/health/llm` — one tiny structured call confirming the active provider + key work. |
| Scripts | `dev` · `build` · `test` (offline vitest) · `test:live` (real Gemini+Tavily, logs to `logs/tests/`) · `db:generate` / `db:push` / `db:seed` (tsx) |
| Tests | Offline: `lib/**/*.test.ts` (scoring, orchestration, provider, json-schema). Live: `tests/live/**` via `vitest.live.config.ts`, gated on keys, outputs to `logs/tests/`. |
| No-key path | The seed demo (`lib/seed.ts` → `/runs/demo`) and HN/Reddit adapters run with no secrets at all. |

---

## Extending it (where things go)

- **New LLM provider** → if OpenAI-compatible, add a case in `lib/llm/index.ts` (baseURL + key +
  models). Otherwise add a file under `lib/llm/providers/` implementing `LLMProvider`. Callers don't change.
- **Adjust rate limits** → edit `lib/llm/config.ts`. **Tune web search** → edit `lib/search/config.ts`.
- **New source** → add an adapter in `lib/adapters/`, register it in `index.ts`, list it in
  `sources.ts`. Nothing else changes.
- **New category** → add to `lib/categories.ts` (canonical fields) + relevant sources' `groups`.
- **Production job runner** → reimplement `lib/pipeline/store.ts` against Inngest + Postgres; the
  API and UI talk to the interface, not the implementation.
- **Compare / merge / profiles** → tables already exist in `lib/db/schema.ts` and scoring is
  deterministic, so these are additive: new routes + UI reusing the `ui/` primitives.
