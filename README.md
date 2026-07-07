# CereBro

*Cerebro* (X-Men) but it's your *bro*. CereBro turns the messy subjective web — Reddit, HN,
forums, the open web — into a **structured, auditable, weighted opinion record** for any target
you point it at, instead of another wall of AI-generated prose.

Give it a target ("RTX 5070 Ti", a laptop, a framework, anything) and the fields you care about.
It gathers opinions from the sources you choose, clusters them into pros/cons with an LLM, then
scores everything with **deterministic, zero-LLM math** — every number traces back to weighted
claims with a source link, so re-weighting or excluding a source recomputes instantly with no
model call. An LLM-written rubric summary sits on top, clearly labeled *synthesized* and never
allowed to outrank the auditable counts.

Bias is treated as a feature: you curate which sources feed a run, not the tool.

Stack: Next.js (App Router, Turbopack) · React 19 · Tailwind v4 · Drizzle ORM + postgres-js
(Supabase) · Anthropic/Gemini/OpenAI-compatible LLM layer · Zod · Vitest.

See [SPEC.md](./SPEC.md) for how the code is organized and [DESIGN.md](./DESIGN.md) for the
visual language.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in the key for your chosen LLM_PROVIDER
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **No keys needed** to explore: the HN + Reddit adapters and the seeded demo run
  (`/runs/demo`) work with zero secrets.
- **LLM key** (pick one, set `LLM_PROVIDER` accordingly): `GEMINI_API_KEY` (default provider),
  `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`.
- **Optional:** `TAVILY_API_KEY` for open-web search, `DATABASE_URL` (Supabase Postgres) for
  persistence — an in-memory job runner works without it.

```bash
npm test        # offline unit tests (no keys required)
npm run build
```
