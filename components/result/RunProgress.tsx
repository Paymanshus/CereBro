"use client";

import { useEffect, useState } from "react";
import { SignalGraph, type Stage } from "@/components/ui/SignalGraph";

const STAGES: { key: string; label: string; log: string }[] = [
  { key: "plan", label: "plan", log: "planning sources across the network" },
  { key: "links", label: "links", log: "tracing threads down the highways" },
  { key: "opinions", label: "opinions", log: "lifting raw opinions off the wire" },
  { key: "cluster", label: "cluster", log: "deduping into weighted claims" },
  { key: "tag", label: "tag", log: "tagging claims to fields" },
  { key: "score", label: "score", log: "computing weighted verdict" },
  { key: "synth", label: "synth", log: "writing the rubric summary" },
];

/**
 * Simulated live run: the pulse travels the neuron highway stage by stage, a
 * terminal log scrolls beneath, then the real results are revealed. (Wired to
 * real pipeline events once Inngest + Realtime land.)
 */
export function RunProgress({
  target,
  children,
}: {
  target: string;
  children: React.ReactNode;
}) {
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (i >= STAGES.length) {
      const t = setTimeout(() => setDone(true), 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setI((n) => n + 1), 850);
    return () => clearTimeout(t);
  }, [i]);

  if (done) return <>{children}</>;

  const stages: Stage[] = STAGES.map((s, idx) => ({
    key: s.key,
    label: s.label,
    status: idx < i ? "done" : idx === i ? "active" : "pending",
  }));

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-3xl flex-col justify-center px-6">
      <p className="label mb-2">reading the world on</p>
      <h1 className="mb-10 font-display text-4xl font-black tracking-[-0.02em] text-paper">
        {target}
      </h1>

      <div className="pb-8">
        <SignalGraph stages={stages} />
      </div>

      <div className="well mt-6 p-4">
        {STAGES.slice(0, Math.min(i + 1, STAGES.length)).map((s, idx) => (
          <p
            key={s.key}
            className="numerals text-xs leading-6 text-paper-dim"
          >
            <span className="text-phosphor-deep">
              {idx === i ? ">" : "✓"}
            </span>{" "}
            {s.log}
            {idx === i && <span className="animate-pulse text-phosphor"> ▋</span>}
          </p>
        ))}
      </div>
    </div>
  );
}
