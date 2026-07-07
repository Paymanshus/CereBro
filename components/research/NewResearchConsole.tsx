"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { KeyButton } from "@/components/ui/KeyButton";
import { Plate } from "@/components/ui/Plate";
import { Switch } from "@/components/ui/Switch";
import { CATEGORIES } from "@/lib/categories";
import { sourcesForCategory, type SourceDef } from "@/lib/sources";
import type { FieldDef } from "@/lib/types";
import { cn } from "@/lib/utils";

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export function NewResearchConsole({
  q = "",
  profile = "general",
}: {
  q?: string;
  profile?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(q);
  const [categoryId, setCategoryId] = useState("general");
  const [selected, setSelected] = useState<FieldDef[]>([]);
  const [draft, setDraft] = useState("");
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      sourcesForCategory("general")
        .general.filter((s) => s.defaultOn)
        .map((s) => [s.id, true]),
    ),
  );
  const [includeSites, setIncludeSites] = useState<string[]>([]);
  const [excludeSites, setExcludeSites] = useState<string[]>([]);

  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const category = CATEGORIES.find((c) => c.id === categoryId)!;
  const { general, preset } = useMemo(
    () => sourcesForCategory(categoryId),
    [categoryId],
  );
  const selectedCount = Object.values(on).filter(Boolean).length;
  const suggestions = category.canonicalFields.filter(
    (cf) => !selected.some((s) => s.key === cf.key),
  );

  const addField = (f: FieldDef) => {
    if (!f.key || selected.some((s) => s.key === f.key)) return;
    setSelected((cur) => [...cur, f]);
  };
  const removeField = (key: string) =>
    setSelected((cur) => cur.filter((s) => s.key !== key));
  const addDraft = () => {
    const label = draft.trim();
    if (label) addField({ key: slug(label), label, canonical: false });
    setDraft("");
  };

  const ready = name.trim() && selectedCount > 0 && selected.length > 0;

  const start = async () => {
    if (!ready || starting) return;
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          target: name.trim(),
          categoryId,
          fields: selected.map((f) => ({
            key: f.key,
            label: f.label,
            canonical: f.canonical,
          })),
          sourceIds: Object.keys(on).filter((id) => on[id]),
          biasProfile: profile,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          includeSites: includeSites.length ? includeSites : undefined,
          excludeSites: excludeSites.length ? excludeSites : undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Could not start the read.");
      }
      const { id } = (await res.json()) as { id: string };
      router.push(`/runs/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the read.");
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <p className="label mb-2">new read · {profile}</p>

      {/* Target */}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="target"
        aria-label="Target name"
        className="w-full bg-transparent font-display text-5xl font-black tracking-[-0.02em] text-paper caret-phosphor outline-none placeholder:text-paper-faint"
      />

      {/* Category */}
      <div className="mt-7">
        <p className="label mb-2.5">category</p>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoryId(c.id)}
              aria-pressed={categoryId === c.id}
              className={cn(
                "border border-black px-3 py-1.5 font-mono text-[0.7rem] uppercase tracking-[0.1em] shadow-[inset_0_1px_0_0_var(--color-seam-light)]",
                categoryId === c.id
                  ? "bg-plate-2 text-phosphor"
                  : "bg-gradient-to-b from-plate-2/40 to-plate/40 text-paper-dim hover:text-paper",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Fields of interest — pick what to score on */}
      <Plate label="fields of interest" className="mt-5">
        {selected.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {selected.map((f) => (
              <button
                key={f.key}
                onClick={() => removeField(f.key)}
                className="group flex items-center gap-1.5 border border-black bg-plate-2 px-2.5 py-1 font-mono text-[0.7rem] tracking-[0.06em] text-phosphor"
                title="remove"
              >
                {f.label}
                <span className="text-paper-faint opacity-0 transition-opacity group-hover:opacity-100">
                  ✕
                </span>
              </button>
            ))}
          </div>
        )}

        {suggestions.length > 0 && (
          <>
            <p className="label mb-2 text-paper-faint">
              suggestions · click to add
            </p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((f) => (
                <button
                  key={f.key}
                  onClick={() => addField(f)}
                  className="chip-suggest flex items-center gap-1.5 px-2.5 py-1 font-mono text-[0.7rem] tracking-[0.06em] text-paper-dim hover:text-paper"
                >
                  {f.label}
                  <span className="text-phosphor-deep">+</span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="well mt-4 flex items-center gap-2 px-3 py-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) =>
              e.key === "Enter" && (e.preventDefault(), addDraft())
            }
            placeholder="add a field you care about"
            className="w-full bg-transparent font-mono text-sm text-paper caret-phosphor outline-none placeholder:text-paper-faint"
          />
          <button onClick={addDraft} className="label hover:text-phosphor">
            add +
          </button>
        </div>
      </Plate>

      {/* Sources / bias */}
      <Plate
        label="sources · your bias"
        aside={<span className="label numerals">{selectedCount} on</span>}
        className="mt-4"
      >
        <SourceGroup title="general" sources={general} on={on} setOn={setOn} />
        {preset.length > 0 && (
          <SourceGroup
            title={`${category.name.toLowerCase()} preset`}
            sources={preset}
            on={on}
            setOn={setOn}
            className="mt-4"
          />
        )}

        {/* Specific sites: include = own search (more weight), exclude = 0 */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TagInput
            label="search selected sites"
            hint="searched on their own"
            accent="phosphor"
            items={includeSites}
            setItems={setIncludeSites}
            placeholder="e.g. anandtech.com"
          />
          {on.web && (
            <TagInput
              label="exclude sites"
              hint="dropped from open web"
              accent="oxide"
              items={excludeSites}
              setItems={setExcludeSites}
              placeholder="e.g. pinterest.com"
            />
          )}
        </div>
      </Plate>

      {/* Advanced — date-bounded web search */}
      <div className="mt-4">
        <button
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="label flex items-center gap-2 hover:text-paper"
        >
          <span className="text-phosphor-deep">{showAdvanced ? "▾" : "▸"}</span>
          advanced
          {(startDate || endDate) && !showAdvanced && (
            <span className="numerals text-paper-faint">
              · {startDate || "…"} → {endDate || "…"}
            </span>
          )}
        </button>
        {showAdvanced && (
          <div className="well rise mt-2 px-4 py-3">
            <p className="label mb-2.5 text-paper-faint">
              date range · open-web (tavily) sources
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="flex items-center gap-2">
                <span className="label">from</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="border border-black bg-chassis px-2 py-1 font-mono text-[0.78rem] text-paper [color-scheme:dark] outline-none"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="label">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="border border-black bg-chassis px-2 py-1 font-mono text-[0.78rem] text-paper [color-scheme:dark] outline-none"
                />
              </label>
              {(startDate || endDate) && (
                <button
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                  className="label hover:text-oxide"
                >
                  clear
                </button>
              )}
            </div>
            <p className="label mt-2.5 text-paper-faint">unset = no limit</p>
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <span className={cn("label", error && "text-oxide")}>
          {error
            ? error
            : starting
              ? "opening the channel…"
              : !name.trim()
                ? "name a target"
                : selected.length === 0
                  ? "pick at least one field"
                  : selectedCount === 0
                    ? "pick at least one source"
                    : "ready"}
        </span>
        <KeyButton variant="primary" onClick={start} disabled={!ready || starting}>
          {starting ? "reading…" : "start read"}
        </KeyButton>
      </div>
    </div>
  );
}

function SourceGroup({
  title,
  sources,
  on,
  setOn,
  className,
}: {
  title: string;
  sources: SourceDef[];
  on: Record<string, boolean>;
  setOn: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="label mb-2.5 text-paper-faint">{title}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sources.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-2.5">
            <Switch
              checked={!!on[s.id]}
              onChange={(v) => setOn((o) => ({ ...o, [s.id]: v }))}
              label={s.name}
            />
            <span
              className={cn(
                "font-body text-sm",
                on[s.id] ? "text-paper" : "text-paper-dim",
              )}
            >
              {s.name}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function TagInput({
  label,
  hint,
  accent,
  items,
  setItems,
  placeholder,
}: {
  label: string;
  hint: string;
  accent: "phosphor" | "oxide";
  items: string[];
  setItems: React.Dispatch<React.SetStateAction<string[]>>;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim().toLowerCase();
    if (v && !items.includes(v)) setItems((cur) => [...cur, v]);
    setDraft("");
  };
  const tone = accent === "phosphor" ? "text-phosphor" : "text-oxide";

  return (
    <div>
      <p className="label mb-2 text-paper-faint">
        {label} · {hint}
      </p>
      {items.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {items.map((d) => (
            <button
              key={d}
              onClick={() => setItems((cur) => cur.filter((x) => x !== d))}
              className={cn(
                "group flex items-center gap-1.5 border border-black bg-plate-2 px-2 py-0.5 font-mono text-[0.68rem] tracking-[0.04em]",
                tone,
              )}
              title="remove"
            >
              {d}
              <span className="text-paper-faint opacity-0 transition-opacity group-hover:opacity-100">
                ✕
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="well flex items-center gap-2 px-2.5 py-1.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
          placeholder={placeholder}
          className="w-full bg-transparent font-mono text-[0.8rem] text-paper caret-phosphor outline-none placeholder:text-paper-faint"
        />
        <button onClick={add} className="label hover:text-phosphor">
          +
        </button>
      </div>
    </div>
  );
}
