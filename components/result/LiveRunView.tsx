"use client";

import { useEffect, useState } from "react";
import { ResultConsole } from "@/components/result/ResultConsole";
import { SignalGraph } from "@/components/ui/SignalGraph";
import { statusToStages } from "@/lib/pipeline/stages";
import type { Run, RunStatus } from "@/lib/types";

interface Snapshot {
  status: RunStatus;
  events: { status: RunStatus; note?: string; at: number }[];
  run: Run | null;
}

/**
 * Live run: polls the API while the pipeline works, driving the signal-on-wire
 * graph from real stage events, then hands off to the interactive results.
 * (Polling is the local-dev transport; Supabase Realtime is the production swap.)
 */
export function LiveRunView({ id, target }: { id: string; target: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/runs/${id}`, { cache: "no-store" });
        if (!res.ok) return;
        const data: Snapshot = await res.json();
        if (!alive) return;
        setSnap(data);
        if (data.status !== "done" && data.status !== "error") {
          timer = setTimeout(poll, 1000);
        }
      } catch {
        if (alive) timer = setTimeout(poll, 1500);
      }
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);

  if (snap?.status === "done" && snap.run) {
    return <ResultConsole run={snap.run} />;
  }

  const stages = statusToStages(snap?.status ?? "queued");
  const events = snap?.events ?? [];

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
        {events.length === 0 && (
          <p className="numerals text-xs leading-6 text-paper-dim">
            <span className="text-phosphor-deep">&gt;</span> opening a channel to the network
            <span className="animate-pulse text-phosphor"> ▋</span>
          </p>
        )}
        {events.map((e, i) => {
          const fallback = e.note?.includes("switched to");
          const marker = e.status === "error" ? "!" : fallback ? "⚠" : "✓";
          return (
            <p
              key={i}
              className={`numerals text-xs leading-6 ${
                fallback ? "text-oxide" : "text-paper-dim"
              }`}
            >
              <span
                className={
                  e.status === "error" || fallback
                    ? "text-oxide"
                    : "text-phosphor-deep"
                }
              >
                {marker}
              </span>{" "}
              {e.note ? `${e.status} · ${e.note}` : e.status}
            </p>
          );
        })}
        {snap?.status === "error" && (
          <p className="numerals mt-2 text-xs leading-6 text-oxide">
            run failed — check ANTHROPIC_API_KEY and source access.
          </p>
        )}
      </div>
    </div>
  );
}
