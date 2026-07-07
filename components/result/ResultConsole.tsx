"use client";

import { useMemo, useState } from "react";
import { Gauge } from "@/components/ui/Gauge";
import { KeyButton } from "@/components/ui/KeyButton";
import { Plate } from "@/components/ui/Plate";
import { Seam } from "@/components/ui/Seam";
import { Switch } from "@/components/ui/Switch";
import { getCategory } from "@/lib/categories";
import { claimWeight, scoreRun, type WeightMode } from "@/lib/scoring";
import type { Claim, FieldScore, Run, SourceRef } from "@/lib/types";
import { cn } from "@/lib/utils";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** Deterministic UTC date — identical on server and client (no locale drift). */
function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function ResultConsole({ run }: { run: Run }) {
  const [claims, setClaims] = useState<Claim[]>(run.claims);
  const [mode, setMode] = useState<WeightMode>("frequency");
  const [activeField, setActiveField] = useState<string | null>(null);

  const fieldLabel = (key: string) =>
    run.fields.find((f) => f.key === key)?.label ?? key;
  const toggleField = (key: string) =>
    setActiveField((cur) => (cur === key ? null : key));

  // The whole verdict recomputes here — no network, no LLM.
  const scored = useMemo(
    () => scoreRun(claims, run.fields, { weightMode: mode }),
    [claims, run.fields, mode],
  );

  const setWeight = (id: string, delta: number) =>
    setClaims((cs) =>
      cs.map((c) => {
        if (c.id !== id) return c;
        const base = claimWeight({ ...c, weightOverride: undefined }, mode);
        const next = Math.max(0, (c.weightOverride ?? base) + delta);
        return { ...c, weightOverride: next };
      }),
    );
  const toggleExcluded = (id: string) =>
    setClaims((cs) =>
      cs.map((c) => (c.id === id ? { ...c, excluded: !c.excluded } : c)),
    );
  const reset = () =>
    setClaims((cs) =>
      cs.map((c) => ({ ...c, weightOverride: undefined, excluded: false })),
    );

  const category = getCategory(run.target.categoryId);
  const maxTotal = Math.max(
    1,
    ...scored.fieldScores.map((f) => f.proWeight + f.conWeight),
  );
  const inView = (c: Claim) => !activeField || c.field === activeField;
  const pros = claims.filter((c) => c.polarity === "pro" && inView(c));
  const cons = claims.filter((c) => c.polarity === "con" && inView(c));

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      {/* ── Verdict header ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="label mb-1.5">
            {category?.name ?? "—"} · {run.biasProfile ?? "general"} ·{" "}
            {formatDate(run.createdAt)}
          </p>
          <h1 className="font-display text-5xl font-black leading-none tracking-[-0.02em] text-paper">
            {run.target.name}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <ConfidenceMeter value={scored.overallConfidence} />
          <Gauge value={Number(scored.overall.toFixed(1))} label="overall" size={120} />
        </div>
      </div>

      {/* ── Controls ───────────────────────────────────────────────── */}
      <div className="mt-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Switch
            checked={mode === "frequency"}
            onChange={(on) => setMode(on ? "frequency" : "flat")}
            label="frequency weighting"
          />
          <span className="label">
            {mode === "frequency"
              ? "weight = sources"
              : "weight = 1 / claim"}
          </span>
        </div>
        <KeyButton onClick={reset}>reset weights</KeyButton>
      </div>

      {/* ── Field meters (click a field to see just its pros/cons) ──── */}
      <Plate
        label="fields"
        aside={<span className="label text-paper-faint">click to filter</span>}
        className="mt-4"
        bodyClassName="p-0"
      >
        {scored.fieldScores.map((f, i) => (
          <div key={f.field}>
            {i > 0 && <Seam />}
            <FieldRow
              fs={f}
              maxTotal={maxTotal}
              active={activeField === f.field}
              onSelect={() => toggleField(f.field)}
            />
          </div>
        ))}
      </Plate>

      {/* Active-field filter indicator */}
      {activeField && (
        <button
          onClick={() => setActiveField(null)}
          className="label mt-4 flex items-center gap-2 hover:text-paper"
        >
          showing <span className="text-phosphor">{fieldLabel(activeField)}</span>{" "}
          only · clear <span aria-hidden>✕</span>
        </button>
      )}

      {/* ── Pros / Cons ────────────────────────────────────────────── */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <ClaimColumn
          title="pros"
          tone="phosphor"
          claims={pros}
          mode={mode}
          fieldLabel={fieldLabel}
          activeField={activeField}
          onField={toggleField}
          onWeight={setWeight}
          onToggle={toggleExcluded}
        />
        <ClaimColumn
          title="cons"
          tone="oxide"
          claims={cons}
          mode={mode}
          fieldLabel={fieldLabel}
          activeField={activeField}
          onField={toggleField}
          onWeight={setWeight}
          onToggle={toggleExcluded}
        />
      </div>

      {/* ── Synthesized rubric ─────────────────────────────────────── */}
      {run.summary && (
        <Plate
          label="synthesized · rubric"
          aside={
            <span className="label text-oxide">llm-written · not counted</span>
          }
          className="mt-4"
        >
          <p className="max-w-3xl font-body text-[0.95rem] leading-relaxed text-paper-dim">
            {run.summary.narrative}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {run.summary.rubric.map((r) => {
              const label =
                run.fields.find((f) => f.key === r.field)?.label ?? r.field;
              return (
                <div key={r.field} className="flex gap-3 py-1.5">
                  <span
                    className={cn(
                      "numerals shrink-0 text-base",
                      r.score >= 5 ? "text-phosphor" : "text-oxide",
                    )}
                  >
                    {r.score}
                  </span>
                  <div>
                    <span className="label text-paper">{label}</span>
                    <p className="font-body text-xs leading-snug text-paper-dim">
                      {r.rationale}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </Plate>
      )}
    </div>
  );
}

/* ── Field row: a diverging volume bar (phosphor pro / oxide con) ───── */
function FieldRow({
  fs,
  maxTotal,
  active,
  onSelect,
}: {
  fs: FieldScore;
  maxTotal: number;
  active: boolean;
  onSelect: () => void;
}) {
  const proPct = (fs.proWeight / maxTotal) * 100;
  const conPct = (fs.conWeight / maxTotal) * 100;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "flex w-full items-center gap-4 px-3.5 py-2.5 text-left transition-colors",
        active ? "bg-plate-2" : "hover:bg-plate-2/40",
      )}
    >
      <span
        className={cn(
          "-ml-3.5 mr-0 h-6 w-[3px] shrink-0",
          active ? "bg-phosphor" : "bg-transparent",
        )}
      />
      <span
        className={cn(
          "w-36 shrink-0 font-body text-sm",
          active ? "text-phosphor" : "text-paper",
        )}
      >
        {fs.label}
      </span>
      <div className="well flex h-3 flex-1 items-stretch overflow-hidden p-0">
        <div
          className="h-full bg-gradient-to-b from-phosphor to-phosphor-deep"
          style={{ width: `${proPct}%` }}
        />
        <div
          className="h-full bg-gradient-to-b from-oxide to-oxide-deep"
          style={{ width: `${conPct}%` }}
        />
      </div>
      <ConfidenceMeter value={fs.confidence} compact />
      <span
        className={cn(
          "numerals w-9 shrink-0 text-right text-base",
          !fs.hasData
            ? "text-paper-faint"
            : fs.score >= 5
              ? "text-phosphor"
              : "text-oxide",
        )}
      >
        {fs.hasData ? fs.score.toFixed(1) : "—"}
      </span>
    </button>
  );
}

/* ── Pro/con column ─────────────────────────────────────────────────── */
function ClaimColumn({
  title,
  tone,
  claims,
  mode,
  fieldLabel,
  activeField,
  onField,
  onWeight,
  onToggle,
}: {
  title: string;
  tone: "phosphor" | "oxide";
  claims: Claim[];
  mode: WeightMode;
  fieldLabel: (key: string) => string;
  activeField: string | null;
  onField: (key: string) => void;
  onWeight: (id: string, delta: number) => void;
  onToggle: (id: string) => void;
}) {
  const maxW = Math.max(
    1,
    ...claims.map((c) => claimWeight({ ...c, excluded: false }, mode)),
  );
  return (
    <Plate
      label={title}
      aside={<span className="label numerals">{claims.length}</span>}
      bodyClassName="p-0"
    >
      {claims.length === 0 && (
        <p className="label px-3.5 py-4 text-paper-faint">none here</p>
      )}
      {claims.map((c, i) => {
        const w = claimWeight(c, mode);
        return (
          <div key={c.id}>
            {i > 0 && <Seam />}
            <div className={cn("px-3.5 py-3", c.excluded && "opacity-40")}>
              {/* field tag ties this claim to its meter above */}
              <button
                type="button"
                onClick={() => onField(c.field)}
                className={cn(
                  "mb-1.5 border border-black px-1.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-[0.1em]",
                  activeField === c.field
                    ? "bg-plate-2 text-phosphor"
                    : "bg-well text-paper-dim hover:text-paper",
                )}
              >
                {fieldLabel(c.field)}
              </button>
              <div className="flex items-start justify-between gap-3">
                <p className="font-body text-sm text-paper">{c.canonicalText}</p>
                <WeightStepper
                  value={w}
                  onDelta={(d) => onWeight(c.id, d)}
                  overridden={typeof c.weightOverride === "number"}
                />
              </div>
              <div
                className="mt-2 mb-2 h-[5px] overflow-hidden"
                style={{ width: `${(w / maxW) * 100}%`, minWidth: 8 }}
              >
                <div
                  className="h-full"
                  style={{
                    background:
                      tone === "phosphor"
                        ? "linear-gradient(180deg,var(--color-phosphor),var(--color-phosphor-deep))"
                        : "linear-gradient(180deg,var(--color-oxide),var(--color-oxide-deep))",
                  }}
                />
              </div>
              <SnippetCarousel refs={c.sourceRefs} />
              <div className="mt-2 flex items-center justify-between">
                <span className="label">
                  {c.sourceCount} source{c.sourceCount === 1 ? "" : "s"}
                </span>
                <button
                  onClick={() => onToggle(c.id)}
                  className="label transition-colors hover:text-paper"
                >
                  {c.excluded ? "include" : "exclude"}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </Plate>
  );
}

/* ── Snippet carousel: every source, not just the first (←/→ to page) ── */
function SnippetCarousel({ refs }: { refs: SourceRef[] }) {
  const [i, setI] = useState(0);
  const n = refs.length;
  if (n === 0) return null;
  const idx = Math.min(i, n - 1);
  const cur = refs[idx];
  const go = (d: number) => setI((x) => (Math.min(x, n - 1) + d + n) % n);

  return (
    <div
      tabIndex={n > 1 ? 0 : -1}
      onKeyDown={(e) => {
        if (n < 2) return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          go(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          go(1);
        }
      }}
      className="rounded-[var(--radius-sm)] outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-phosphor"
    >
      <p className="font-body text-xs italic leading-snug text-paper-dim">
        &ldquo;{cur.snippet}&rdquo;
      </p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <a
          href={cur.url}
          target="_blank"
          rel="noreferrer"
          className="label truncate hover:text-phosphor"
          title={cur.url}
        >
          {cur.sourceName ?? "source"}
          {cur.author ? ` · ${cur.author}` : ""}
        </a>
        {n > 1 && (
          <span className="flex shrink-0 items-center gap-1.5">
            <CarouselKey label="‹" onClick={() => go(-1)} />
            <span className="numerals text-[0.625rem] text-paper-faint">
              {idx + 1}/{n}
            </span>
            <CarouselKey label="›" onClick={() => go(1)} />
          </span>
        )}
      </div>
    </div>
  );
}

function CarouselKey({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="numerals grid h-4 w-4 place-items-center border border-black bg-gradient-to-b from-plate-2 to-plate text-paper-dim shadow-[inset_0_1px_0_0_var(--color-seam-light)] hover:text-phosphor active:translate-y-[1px]"
    >
      {label}
    </button>
  );
}

function WeightStepper({
  value,
  onDelta,
  overridden,
}: {
  value: number;
  onDelta: (d: number) => void;
  overridden: boolean;
}) {
  return (
    <div className="well flex shrink-0 items-center gap-1.5 px-1.5 py-0.5">
      <StepKey label="−" onClick={() => onDelta(-1)} />
      <span
        className={cn(
          "numerals w-5 text-center text-sm",
          overridden ? "text-phosphor" : "text-paper",
        )}
      >
        {value}
      </span>
      <StepKey label="+" onClick={() => onDelta(1)} />
    </div>
  );
}

function StepKey({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="numerals grid h-5 w-5 place-items-center border border-black bg-gradient-to-b from-plate-2 to-plate text-paper-dim shadow-[inset_0_1px_0_0_var(--color-seam-light)] hover:text-phosphor active:translate-y-[1px]"
    >
      {label}
    </button>
  );
}

/* ── Confidence as a 4-segment etched meter ─────────────────────────── */
function ConfidenceMeter({
  value,
  compact,
}: {
  value: number;
  compact?: boolean;
}) {
  const filled = Math.round(value * 4);
  return (
    <div className={cn("flex flex-col gap-1", compact ? "w-12" : "w-16")}>
      {!compact && <span className="label">coverage</span>}
      <div className="flex gap-0.5">
        {Array.from({ length: 4 }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-2 flex-1 border border-black",
              i < filled
                ? value < 0.4
                  ? "bg-oxide"
                  : "bg-phosphor"
                : "bg-well",
            )}
          />
        ))}
      </div>
    </div>
  );
}
