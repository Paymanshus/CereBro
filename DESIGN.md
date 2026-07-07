# CereBro — Design System

> *Cerebro* (X-Men) but it's your *bro*. You sit at a console at the end of the wire and
> read the world's sentiment off the highways of the (social) network. This document is the
> single source of truth for how CereBro looks and feels. When code and this file disagree,
> this file wins — fix the code.

---

## 1. The idea, in one breath

CereBro turns the messy subjective web into a **structured, auditable, weighted opinion record**.
The product is a piece of **hardware** you operate — a tactile dark console with engraved plates,
physical switches, and analog gauges — wired into a faint **neuron/constellation field** that
represents the social network you're reading. A research run is an *investigation travelling down
the highways*: a signal pulses from node to node along the wire as each pipeline stage completes.

Two feelings, held at once: **modern × nostalgia** (a "hackerman" console) without the
green-on-black cliché. The restraint is the point.

---

## 2. Non-negotiable rules

These come straight from the brief. Do not soften them.

1. **Single dark theme. No light/dark toggle.** The skeuomorphic surfaces fix the palette; there
   are no per-mode design decisions to make.
2. **Squary, not round.** Radii live in `0–3px` (`--radius-sm: 1px`, `--radius: 2px`,
   `--radius-md: 3px`). **No pills. No over-rounded blobs.** A panel screw-hole is as round as it gets.
3. **Cards are used scarcely.** Default to engraved **seams** and recessed **wells** on a
   continuous surface. Reach for a raised **plate** only when content genuinely needs a physical
   panel. Never build a sea of cards.
4. **Minimal text.** No marketing subtitles, no catchy taglines. The killed example — *"Deep
   research. Real opinions."* — is the canonical thing **not** to do. Section labels are terse and
   lowercase (`sources`, `pros`, `cons`, `coverage`). The wordmark is the only large copy.
5. **No emojis. No off-the-shelf icon sets. No AI-default coloring.** Custom etched line-glyphs
   only, sparingly. The `✓ > ! ✕` characters used in terminal logs are typographic marks, not icons.
6. **No literal brains.** The metaphor is neurons / nodes / signal-on-wire — the *network*, not the
   organ. A faint constellation field, not a brain illustration.
7. **The landing page is the wordmark and nothing else** until the user acts (§7).

---

## 3. Typography

Deliberately non-default. **No Inter, IBM Plex, Geist, or any AI-favorite face.** The pairing logic
— characterful **serif** display + **pixel-mono** data + **quiet grotesque** body — is what keeps
CereBro from reading as generic SaaS. The mono doing the *data* work is the load-bearing choice.

| Role | Face | Token | Where |
|---|---|---|---|
| **Display / wordmark** | **Fraunces** (variable old-style serif, italic available) | `--font-display` / `font-display` | `CereBro` wordmark, target names, big numerals |
| **Data / labels / chrome** | **Departure Mono** (self-hosted retro pixel terminal) | `--font-mono` / `font-mono` | scores, field labels, source tags, progress logs, every `.label` and `.numerals` |
| **Body / UI prose** | **Hanken Grotesk** (warm humanist grotesque) | `--font-body` / `font-sans` | sentences, snippets, helper text |

- Fonts are wired in `app/layout.tsx`: Fraunces + Hanken via `next/font/google`, Departure Mono via
  `next/font/local` (`app/fonts/DepartureMono-Regular.woff2`). They set CSS variables on `<html>`;
  `@theme` in `globals.css` maps those to Tailwind `font-*` utilities.
- `.label` — the workhorse etched caption: mono, `0.6875rem`, `letter-spacing: 0.14em`, uppercase,
  `--color-paper-dim`. Use it for every small system label.
- `.numerals` — mono + `tabular-nums`. Use for any number that should align in a column or tick.
- The wordmark sets `Cere` in `--color-paper` and `Bro` in `--color-phosphor` (with a glow). That
  split *is* the logo — "your bro" lit up on the console. Don't restyle it per-screen.
- Body uses `font-feature-settings: "ss01"`.

---

## 4. Color — phosphor + oxide duotone on a green-black chassis

Single dark theme. Never pure black (a hair of green lives in the chassis); never pure white (text
is paper-warm). The accent system is a **duotone**: phosphor green = positive/active, oxide rust =
negative. This duotone — not a single acid accent — is a primary differentiator from the
near-black + one-bright-color AI default.

All tokens live in `app/globals.css` `@theme` and are exposed as Tailwind utilities
(`bg-chassis`, `text-phosphor`, `border-oxide`, opacity modifiers like `/40` work).

### Surfaces (deepest → raised)
| Token | Hex | Role |
|---|---|---|
| `--color-well` | `#0a0e0c` | recessed input wells (text sits *in* the metal) |
| `--color-chassis` | `#0e1311` | the page / deepest field |
| `--color-chassis-2` | `#111714` | faint panel zone |
| `--color-plate` | `#161d1a` | raised plates |
| `--color-plate-2` | `#1b2421` | hovered / active plate, top of plate gradient |

### Ink
| Token | Hex | Role |
|---|---|---|
| `--color-paper` | `#e8e4d9` | primary text — warm off-white, **not** `#fff` |
| `--color-paper-dim` | `#8a938c` | secondary text, labels |
| `--color-paper-faint` | `#59615b` | placeholders, tertiary hints |

### Accents — use sparingly
| Token | Hex | Role |
|---|---|---|
| `--color-phosphor` | `#7fe0a8` | PRIMARY — positives, pros, score arcs, active states, the lit `Bro` |
| `--color-phosphor-deep` | `#5fbf87` | pressed/edge of green elements, terminal `✓ >` marks |
| `--color-phosphor-glow` | `#7fe0a833` | soft glow halos behind lit elements |
| `--color-oxide` | `#d98e5a` | negatives / cons — warm rust, **NOT** alarm red |
| `--color-oxide-deep` | `#c0563c` | strong cons, error marks |
| `--color-brass` | `#9a7b4f` | metallic hairline trim, very sparse |

### Seams (the bevel system)
| Token | Value | Role |
|---|---|---|
| `--color-seam-light` | `#ffffff0d` | top-edge bevel highlight |
| `--color-seam-dark` | `#00000088` | bottom shadow / engraved line |

**Discipline:** phosphor is an accent, not a fill. A screen that's mostly green has failed. Most of
any view is chassis + paper-dim labels; phosphor appears only where something is *positive*,
*active*, or *the one thing to look at*.

---

## 5. Skeuomorphic surface language

Three primitives describe every surface. They are CSS helper classes in `globals.css`; the React
components in `components/ui/` compose them.

- **`.plate`** — a physical panel screwed to the chassis. `180deg` gradient `plate-2 → plate`,
  `1px #000` border, and a three-part shadow: inner top highlight (`seam-light`), a `1px` bottom
  seam (`seam-dark`), and a soft drop shadow. Sits *proud* of the surface.
- **`.well`** — a recessed input/well. Darker than the surface (`--color-well`), inner top shadow,
  faint bottom highlight. Text and inputs sit *down inside* the metal.
- **`.seam`** — a hairline engraved joint between regions: a dark `border-top` with a `1px`
  highlight beneath. The default separator — prefer this over drawing another card.

Buttons are raised with a lit top edge and **press inset** (see `KeyButton`). Switches are real
rocker toggles, never pills (see `Switch`). Scores are **analog VU gauges** with engraved ticks and
a glowing phosphor arc (see `Gauge`) — never a flat progress ring. Sentiment is shown as **etched
meter channels** filling phosphor (pro) vs oxide (con) by weight (see `MeterChannel`).

### Chassis texture
- **`.grain`** (on `<body>`) — a fixed, `pointer-events:none` SVG `fractalNoise` layer at `0.04`
  opacity, `mix-blend-mode: overlay`, `z-index: 60`. CRT-ish film grain over everything.
- **`.vignette`** (on `<body>`) — a fixed radial darkening toward the edges for tube curvature.

---

## 6. Signature element — *signal on the wire*

The one thing CereBro is remembered by. The pipeline stages
(`plan → links → opinions → cluster → tag → score → synth`) are rendered as **nodes on a neuron
highway**, and a phosphor **pulse travels the trace** between them as each stage completes. This is
the "investigation down the highways of the network" metaphor made literal, and it doubles as the
live-progress indicator — function and identity in the same element.

- Implemented in `components/ui/SignalGraph.tsx` (rotated-square `StageNode`s + `Trace`s with the
  `pulseTrace` keyframe sweep). Driven live by `lib/pipeline/stages.ts` `statusToStages()`.
- Behind everything sits `components/NeuronField.tsx` — a cheap canvas constellation: nodes drift,
  link when within ~132px, faint phosphor traces. It's the ambient "social network" the console is
  plugged into. `prefers-reduced-motion` freezes it.

Spend boldness here. Everything around the signal graph stays quiet.

---

## 7. The landing page (hard spec)

`/` is, at rest, **only**:

1. the **CereBro** wordmark, centered, **very large** (`Cere` paper, `Bro` phosphor+glow);
2. a single centered search **well**;
3. the neuron field + grain + vignette behind them.

**No title text beyond the wordmark. No subtitle. No description. No cards. No nav.** When the user
focuses/submits the search, bias **profiles + recent targets** progressively **rise in** beneath the
well (`.rise` / `consoleRise` keyframe) — *nothing* is shown before that act. There is no autofocus;
the page is calm until touched. Implemented in `components/SearchConsole.tsx`.

- **Dismiss:** Escape or a click outside the console closes the disclosure.
- **Recents** are real (`GET /api/runs`), fetched only when the drawer opens; each row links to its run.
- **Set-up key:** typing ≥1 char reveals a primary `KeyButton` that reads **`set up →`** (rightwards
  arrow), never "launch"/"start" — the next screen is *setup*, not the read. It slides up on typing
  and down when cleared via a CSS `transition` on opacity+translate (auto-reverses both ways, smooth
  cubic-bezier), `pointer-events:none` while hidden, reduced-motion respected.

### Filter chips (fields, included/excluded sites)
The "add/remove tag" vocabulary for choosing fields-of-interest and include/exclude site lists:
- **Suggestion chip** (not yet added): `.chip-suggest` — dashed border + faint diagonal hatch,
  dimmed text, a phosphor `+` on the right. Click to add. Canonical fields are *suggestions*, never forced.
- **Selected chip**: solid plate, accent text (phosphor for fields/include, oxide for exclude); a
  low-opacity grey `✕` fades in on hover to remove. Like adding/removing filter tags.

---

## 8. Motion

Restrained and diegetic — motion belongs to the *machine*, not to decoration.

- `pulseTrace` — the phosphor pulse sweeping an active pipeline trace (the signature).
- `consoleRise` / `.rise` — the slow disclosure of the landing drawer and stacked console sections.
- The neuron field drifts slowly and ambiently.
- **Everything respects `prefers-reduced-motion`**: a global rule in `globals.css` collapses
  animation/transition durations to ~0 and freezes the field. No exceptions.

No scattered hover-sparkle. One orchestrated moment (the wire lighting up) beats many small ones.

---

## 9. Iconography & data display

- **Icons:** custom etched line-glyphs only, minimal — a source node, a wire/trace, a gauge tick, a
  switch. No emoji, no icon library, no decorative clip-art.
- **Scores:** analog `Gauge` dial (0–10), engraved ticks, glowing phosphor arc, mono numerals.
  Numbers round deterministically (server == client) to avoid hydration drift.
- **Sentiment:** diverging `MeterChannel` — phosphor fill (pros) vs oxide fill (cons), width = weight.
- **Field ↔ claim linkage:** every field meter is clickable and filters the pros/cons to that field (active row lit phosphor, a "showing X only · clear" chip appears). Each pro/con carries its **field tag** (also clickable) so the relationship is never ambiguous.
- **Multi-source claims:** a claim's snippet is a **carousel** over *all* its `sourceRefs` — `‹ i/N ›` keys plus ←/→ arrow keys when focused; the source name links out. Never just the first source.
- **The synthesized rubric** is always visually demoted and explicitly labeled (e.g.
  *"llm-written · not counted"*). It must never look like it outranks the auditable counts. This is
  an honesty rule as much as a design one: every number traces to weighted claims with a source.

---

## 10. Component vocabulary (build screens only from these)

Primitives in `components/ui/` — compose every screen from them so the skeuomorphism stays consistent:

| Primitive | Role |
|---|---|
| `Plate` | raised labelled panel (use scarcely) |
| `Seam` | engraved hairline separator (the default divider) |
| `KeyButton` | tactile key; `variant="primary"` is the phosphor action key; press = inset |
| `Switch` | physical rocker toggle (source/bias selection) |
| `Gauge` | analog VU score dial |
| `MeterChannel` | etched diverging pro/con sentiment bar |
| `SignalGraph` | the signal-on-wire stage graph (signature) |
| `NeuronField` | ambient constellation background |

If a new screen needs a shape these don't cover, add a primitive here first — don't one-off it.

---

## 11. Quality floor (non-negotiable, unannounced)

Responsive down to mobile · visible keyboard focus · `prefers-reduced-motion` respected ·
semantic controls (`aria-pressed`, `aria-label` on icon-only/placeholder inputs) · no layout shift
from hydration (deterministic rounding, UTC date formatting). Meet it without decorating it.
