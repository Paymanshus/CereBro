# CereBro — Design & V1 Plan

**CereBro** = *Cerebro* (X-Men) but it's your *bro*. A "deep-research agent" whose output is
**structured, auditable, weighted opinion data** instead of prose — with bias treated as a
*feature* (you curate your sources) and a **no-LLM comparison layer** over a shared schema.
You sit at the console and travel the highways of the (social) network, reading the world's
sentiment off the wire.

Reference image: `cerebros_noimg.png` (the working-dir mockup) is the visual north star — but the
written brief below **overrides** its more generic SaaS bits: go *more* skeuomorphic, squarer,
fewer words, wordmark-only landing.

---

## Context

Deep-research tools output long text. This tool instead converts the messy subjective web
(Reddit, HN, forums, etc.) into a **semi-structured, traceable opinion record** about any target:
clustered pros/cons (each carrying a source-count weight), per-field scores against the
dimensions *you* say you care about, and a guardrailed rubric summary on top. Because every
target is stored against a shared canonical schema, any two targets — or the same target across
time — can be compared **without spending a single extra LLM call**.

Honest framing (a design principle, not marketing): this is **transparent aggregation**, not true
"objectivity." Every number must trace back to weighted claims with a snippet + source link. The
LLM rubric summary is clearly labeled as *synthesized* and **never silently overrides** the
auditable counts.

---

## Locked decisions (from Q&A)

| Area | Decision |
|---|---|
| Purpose | General opinion-mining engine (any target; products are the first vertical) |
| Platform | Web app — Next.js (App Router) on Vercel |
| Structuring | **Hybrid**: user-defined, category-agnostic scored fields **+** frequency-weighted clustered pros/cons **+** rubric-scored summary layered on top |
| Sentiment repr. | Pros/cons lists (snippet + source); counts → score; **weights editable**; default weight = #sources that mention the claim; per-field numeric scores; rubric numeric |
| Data acquisition | **Source-adapter abstraction**; free first (web tools + free APIs), paid pluggable later |
| Persistence | Postgres (Supabase) + JSONB columns |
| Bias model | **Profiles + category presets combined** + Fav Sites + ad-hoc additions |
| Run model | **Async job + live progress** streaming |
| Field alignment | **Canonical core per category + custom extras** |
| Versioning | Immutable timestamped snapshots **+ git-like clean merge** (conflicts → keep-new/keep-old, reusing the compare/diff UI) |
| Compare output | Field score table + per-field winner · weighted overall ranking · confidence/coverage signals |
| **V1 scope** | **Single-target full pipeline** end-to-end (compare/profiles/merge deferred but schema-ready) |

---

## Architecture overview

```
Intake ─▶ Source Plan ─▶ Link Gather ─▶ Opinion Extract ─▶ Cluster ─▶ Field Tag ─▶ Score ─▶ Rubric Synth ─▶ Persist Snapshot
        (per-adapter)   (adapters)      (fetch+snippet)   (dedup→   (batched,    (NO-LLM)  (guardrailed,
                                                           weights)  cheap LLM)            labeled)
```

**Where the LLM is used:** query planning (light), opinion extraction from messy pages, claim
clustering, field tagging + pro/con assignment, rubric synthesis.
**Where it is NOT:** all scoring math, weighting, comparison, ranking, coverage signals, and merge
logic — these are deterministic TypeScript so re-weighting and comparison are instant and free.

### Pipeline stages (detail)
1. **Intake** — target + category (loads canonical field set) + user's custom fields-of-interest + source selection (bias profile / presets / Fav Sites / ad-hoc).
2. **Source planning** — per selected adapter, generate concrete search queries for the target.
3. **Link gathering** — each adapter runs its queries → candidate threads/posts with metadata.
4. **Opinion extraction** — fetch content; extract atomic *opinion units* = `{snippet, sourceUrl, author?, ts?}`. Prefer the smallest faithful snippet to minimize LLM work.
5. **Clustering** — dedup/merge opinion units expressing the same claim → **clustered claims**, each with `sourceCount` (this is the default weight) and the list of supporting source refs.
6. **Field tagging (batched)** — map each clustered claim to canonical/custom fields; assign polarity (pro/con) and an optional intensity. Batched to keep cost down (cluster *before* tagging so there are fewer items).
7. **Scoring (deterministic)** — per-field score from weighted pros/cons; overall from field-weighted aggregate. See "Scoring model."
8. **Rubric synthesis (guardrailed)** — LLM receives field scores + top claims, emits a rubric-scored narrative summary. Stored **separately**, flagged `synthesized: true`.
9. **Persist snapshot** — write run + claims + field scores + summary.

---

## Data model (Postgres + Drizzle ORM)

Relational for queryable entities (comparison/coverage need SQL), JSONB for flexible per-run shapes.

- `categories` — `{ id, name, canonical_fields: jsonb }` — canonical field definitions per category.
- `targets` — `{ id, name, category_id, metadata: jsonb }` — the thing being researched.
- `sources` — `{ id, name, adapter_type, category_scope, is_default }`.
- `bias_profiles` — `{ id, name, source_ids: jsonb, owner_id }`.
- `fav_sites` — `{ id, url, label, owner_id }`.
- `runs` — `{ id, target_id, status, bias_snapshot: jsonb, fields_requested: jsonb, result: jsonb, parent_run_ids: jsonb, created_at }` — one immutable snapshot; full fidelity in `result`.
- `claims` — `{ id, run_id, field, polarity, canonical_text, snippet, source_count, weight, source_refs: jsonb }` — **flattened/queryable** for comparison + re-weighting.
- `field_scores` — `{ id, run_id, field, score, pro_weight, con_weight, source_count, confidence }` — flattened for fast cross-run/cross-target compare.

> Dual storage (full `runs.result` JSONB + flattened `claims`/`field_scores`) buys both fidelity
> and cheap comparison queries. `parent_run_ids` powers merges (a merged run references its parents).

---

## Source adapters (the scale lever)

```ts
interface SourceAdapter {
  id: string
  supports(category: Category): boolean
  plan(target: Target, category: Category, opts): Query[]
  fetch(query: Query): Promise<OpinionUnit[]>   // { snippet, sourceUrl, author?, ts? }
}
```

V1 adapters (all free):
- **WebSearchAdapter** — built-in WebSearch + WebFetch; generic fallback for any category.
- **HNAdapter** — HN Algolia API (free, no key).
- **RedditAdapter** — public Reddit JSON endpoints (mind rate limits/UA).

Pluggable later behind the same interface: Exa / Tavily / Brave / SerpAPI, X/Twitter, HuggingFace,
hardware forums. Category presets map a category → a default adapter+source set.

---

## Scoring model (deterministic, editable)

- **Default weight** of a claim = `sourceCount` (a pro backed by 5 sources weighs 5× one backed by 1). Toggle to flat `weight = 1`.
- **Per-field score** from weighted pros/cons. Store both:
  - normalized `0..10` = `10 * proW / (proW + conW)`
  - net `proW − conW`
- **Overall** = field-weighted aggregate; field weights default equal, user-editable.
- **User edits** (per-claim weight, per-field weight, include/exclude a claim) recompute scores **client/server-side with zero LLM calls**.
- **Confidence/coverage** per field = f(sourceCount, source diversity); low coverage is flagged so thin research isn't shown as confident.

---

## Comparison & merge (no-LLM, deterministic)

- **Compare N targets/runs** → aligned field-score table (canonical core guarantees alignment; custom extras shown where present) + per-field winner + weighted overall ranking + coverage flags + merged pros/cons (shared vs unique, with source counts).
- **Re-research / over-time** → each run is a snapshot; a **git-like clean merge** between old and new run of the same target: new pros/cons auto-added, scores recomputed; non-clean changes (replaced summary, conflicting wording/score) surface a **keep-new / keep-old** conflict UI that **reuses the compare/diff view**. Result is a new merged run referencing both parents.

---

## Async execution + live progress

- **Orchestration:** durable step-function runner so each pipeline stage is a checkpointed, retryable step (survives serverless timeouts; "build to scale"). Recommend **Inngest** (free tier, first-class Vercel + Next.js, steps map 1:1 to pipeline stages); Trigger.dev is the alt.
- **Progress to UI:** stages write status into `runs.status`/partial `result`; client subscribes via **Supabase Realtime** (or SSE polling the run row) and renders source-plan → fetch → tag → synthesize live.
- Abstract behind a small `JobRunner` interface so the runner is swappable.

---

## Tech stack

- **Next.js** (App Router, TS) on **Vercel**; **Tailwind + shadcn/ui** (tables/compare views).
- **Supabase**: Postgres + Realtime (Auth later for multi-user profiles/Fav Sites).
- **Drizzle ORM** (typed, JSONB-friendly).
- **Inngest** for durable pipeline orchestration.
- **Anthropic SDK (Claude)** for the LLM stages, with **Zod**-validated structured outputs as guardrails. Suggested model split (verify against `/claude-api` before wiring):
  - batched clustering + field tagging → **`claude-haiku-4-5-20251001`** (cheap, high-volume), via the **Message Batches API** for large runs.
  - rubric synthesis → **`claude-sonnet-4-6`** (or `claude-opus-4-8` for the highest-stakes summaries).
  - **Prompt caching** on the shared rubric/field instructions to cut cost.

---

## Design system — "console at the end of the wire"

**Mood:** skeuomorphic hardware console × modern-nostalgia × hackerman (without the green-on-black
cliché). Tactile dark plates, engraved seams, physical switches, analog gauges. A faint
**neuron/constellation field** behind everything — nodes + thin connective traces — because a
search is an *investigation travelling down the highways of the (social) network*. Few literal
brains; mostly neurons, nodes, signal-on-wire.

**Hard rules (from the brief):**
- **Single dark theme**, no light/dark toggle. Skeuomorphic surfaces fix the palette; no per-mode design decisions.
- **Squary, not round.** Radii `0–3px`. No pills, no over-rounded blobs.
- **Cards used scarcely** — only when content genuinely needs a physical plate. Default to engraved seams/wells on a continuous surface, not a sea of cards.
- **No emojis, no generic icon-set clutter, no AI-default coloring.** Custom etched line-glyphs only, sparingly.
- **Minimal text.** No marketing subtitles, no catchy taglines (kill "Deep research. Real opinions."). Section labels are terse (`sources`, `pros`, `cons`, `coverage`).

### Typography (deliberately non-default; no Inter / IBM Plex / Geist)
- **Wordmark + display:** **Redaction** (Titmouse/Forest, free) — inky, ink-trapped, nostalgic, very skeuomorphic. *Alt:* **Fraunces** (variable, characterful old-style) or **Instrument Serif**.
- **Data / numerals / labels / system chrome:** **Departure Mono** (free, retro pixel-terminal) — the score readouts, field labels, source tags, progress logs. This carries the "wire/terminal" feel. *Alt:* **Berkeley Mono** (paid) or **Spline Sans Mono**.
- **Body / longer UI text:** **Hanken Grotesk** (warmer, less ubiquitous than Inter). *Alt:* **Schibsted Grotesk**.
- Pairing logic: characterful **serif** display + **pixel-mono** data + **quiet grotesque** body. The mono doing the data work is what keeps it from reading as generic SaaS.

### Color (single dark theme, phosphor + oxidized-amber duotone)
Not pure black — a dark surface with a faint green undertone, paper-warm text.
- `--surface-base   #0E1311`  near-black with a hair of green (the deepest field)
- `--surface-raised #161D1A`  plates/wells sit here, with bevel
- `--surface-inset  #0A0E0C`  recessed input wells
- `--seam-light     rgba(255,255,255,0.05)`  top-edge bevel highlight
- `--seam-dark      rgba(0,0,0,0.55)`  bottom shadow / engraved line
- `--text           #E8E4D9`  warm off-white (paper, not #fff)
- `--text-dim       #8A938C`  secondary / labels
- `--phosphor       #7FE0A8`  PRIMARY accent — positives, score arc, active states (sparingly)
- `--phosphor-deep  #5FBF87`  pressed/edge of green elements
- `--oxide          #D98E5A`  negatives/cons — warm rust, NOT alarm-red
- `--oxide-deep     #C0563C`  strong cons
- `--brass          #9A7B4F`  metallic hairline trim, very sparse
- Neuron field: dim teal/green nodes + hairline traces at low opacity, slow parallax.

### Skeuomorphic component language
- **Plates:** 1px dark outer border + 1px inner top highlight (bevel) + soft drop shadow = a physical panel screwed to the chassis.
- **Wells (inputs/search):** recessed, inner shadow, darker than surface — text sits *in* the metal.
- **Buttons:** raised with a lit top edge; **press = inset**. Primary action = a tactile phosphor key.
- **Switches/checkboxes (bias/source selection):** real toggle switches + etched check-boxes, never pills.
- **Separators:** engraved seams (dark line + 1px highlight beneath), like panel joints.
- **Score readout:** an **analog gauge / VU-meter** dial (engraved ticks, glowing phosphor arc, mono numerals) — not a flat progress ring.
- **Sentiment bars:** etched meter channels filling phosphor (pros) vs oxide (cons), weight = fill.
- **Texture:** low-opacity film-grain/noise over the whole app + a soft vignette for CRT tactility.
- **Progress = signal on the wire:** the pipeline stages (plan → links → opinions → tag → synth) are **nodes on a neuron highway**; a pulse travels the trace between them as each stage completes. This *is* the "investigation down the highways" metaphor, made literal.

### Iconography
Custom etched line-glyphs only, minimal: a source node mark, a wire/trace, a gauge tick, a switch.
No emoji, no off-the-shelf icon set, no decorative AI clip-art.

## Frontend routes (V1 builds the first three)

- `/` **Landing — wordmark only.** Centered, very large **CereBro** wordmark + a single centered
  search **well**, over the neuron field. **No title text beyond the wordmark, no subtitle, no
  description, no cards.** On focus/click of the search, bias **profiles + recent targets**
  progressively fade/slide in *beneath* the well (progressive disclosure) — nothing before that.
- `/research/new` — target + category + fields-of-interest + source selection (physical switches) → start run. Terse labels, no helper prose.
- `/runs/[id]` — live progress as the **signal-on-wire** stage graph; then result: clustered pros/cons (snippet + source link) in etched meter channels, per-field gauges, the analog overall-score dial, rubric summary (clearly labeled *synthesized*), **weight editors** with instant no-LLM recompute.
- *(deferred)* `/compare`, `/diff/[a]/[b]`, `/settings` (profiles, Fav Sites, canonical field sets) — reuse the same plate/gauge/meter vocabulary.

### Implementation notes for the design system
- Tailwind theme tokens map 1:1 to the CSS variables above; shadcn/ui components are **restyled** (squared radii, bevel shadows, mono labels) — do not ship their default rounded look.
- Self-host the fonts (`next/font/local` for Redaction + Departure Mono; Hanken via `next/font/google`).
- Neuron field + grain as a fixed background layer (canvas/SVG for nodes, a tiling noise PNG for grain); keep it cheap and behind a `pointer-events:none` layer.
- Build a tiny set of primitives first — `<Plate>`, `<Well>`, `<KeyButton>`, `<Switch>`, `<Gauge>`, `<MeterChannel>`, `<Seam>`, `<SignalGraph>` — and compose every screen from them so the skeuomorphism stays consistent.

---

## V1 milestone — single-target full pipeline

**Goal:** one target → source plan → fetch → clustered frequency-weighted pros/cons + per-field
scores + rubric summary, persisted and viewable with live progress and editable weights.

Build order:
1. **Scaffold + design foundation** — Next.js + Tailwind/shadcn; Supabase project; Drizzle schema (all tables above, even deferred ones, so later features are additive); seed 1–2 `categories` with canonical fields. Wire the **design tokens** (CSS vars → Tailwind theme), self-hosted fonts (Redaction, Departure Mono, Hanken Grotesk), the neuron-field + grain background layer, and the skeuomorphic primitives (`<Plate> <Well> <KeyButton> <Switch> <Gauge> <MeterChannel> <Seam> <SignalGraph>`). Build the **wordmark-only `/` landing** with progressive-disclosure search as the first real screen.
2. **Adapters** — `SourceAdapter` interface + HN + WebSearch adapters (Reddit if time). Return `OpinionUnit[]`.
3. **Pipeline as Inngest steps** — plan → gather → extract → cluster → tag → score → synthesize → persist; each step checkpoints to `runs`.
4. **LLM stages** — Zod-guarded clustering, field tagging (batched), rubric synth; model split + prompt caching above.
5. **Scoring module** — pure TS: weighting, per-field + overall scores, confidence. Unit-tested.
6. **UI** — `/research/new` (switch-based source selection) and `/runs/[id]` with the signal-on-wire progress graph, analog score dial + etched sentiment meters, and weight editors (recompute via the scoring module, no LLM). Composed entirely from the step-1 primitives so the skeuomorphism stays consistent.

**Deferred but schema-ready:** multi-product compare UI, bias-profile management UI, merge/diff UI,
paid adapters, Auth/multi-user. Their tables, the `SourceAdapter` interface, `parent_run_ids`, and
the deterministic scoring/compare functions are all built in V1 so these are purely additive.

---

## Open considerations (worth a decision during build)

- **Cost guardrails:** per-run token/$ ceiling; cap sources/opinion-units per run; cluster *before* tagging to shrink the batch.
- **Snippet vs. quote fidelity:** raw substring (cheapest, most auditable) vs. lightly normalized claim text. Recommend storing **both** raw snippet + canonical_text.
- **Reddit/X ToS & rate limits:** keep scraping polite (UA, backoff); the adapter boundary isolates any source we later have to swap for a paid API.
- **Canonical field seeding:** start with 1–2 categories hand-authored; later allow LLM-suggested canonical fields reviewed by you.
- **Auth:** single-user (you) for V1; Supabase Auth slots in when Fav Sites/profiles go multi-user.

---

## Verification (end-to-end for V1)

0. `npm run dev`; open `/` — confirm **only** the large CereBro wordmark + centered search well over the neuron field (no subtitle/cards); focusing the search progressively reveals profiles/recent targets. Spot-check fonts loaded (Redaction/Departure Mono/Hanken), squared radii, bevel/grain, no emojis/pills.
1. Open `/research/new`, enter a real target (e.g. a specific GPU or LLM) with 2–3 fields-of-interest and HN+Web sources.
2. Watch `/runs/[id]` stream stages live; confirm each Inngest step checkpoints in the `runs` row.
3. Inspect the result: pros/cons each show a snippet + working source link; a claim mentioned by N sources has weight N; per-field scores and overall reconcile with the claim weights.
4. Edit a claim/field weight → scores recompute **instantly with no new LLM call** (verify via network tab / Inngest dashboard: no new run).
5. Confirm the rubric summary is stored separately and labeled "synthesized," and does not alter the counted scores.
6. DB check: `runs`, `claims`, `field_scores` populated; `result` JSONB holds full fidelity.
7. Unit tests green for the scoring module (weighting, per-field, overall, confidence).