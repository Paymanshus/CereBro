"use client";

import { cn } from "@/lib/utils";

export type StageStatus = "pending" | "active" | "done" | "error";
export type Stage = { key: string; label: string; status: StageStatus };

/**
 * THE signature. The research pipeline drawn as nodes on a neuron highway; a
 * phosphor pulse travels the trace into whichever stage is currently running.
 * This is the "investigation down the highways" made literal.
 */
export function SignalGraph({ stages }: { stages: Stage[] }) {
  return (
    <div className="flex w-full items-center">
      {stages.map((s, i) => (
        <div key={s.key} className="flex flex-1 items-center last:flex-none">
          <StageNode stage={s} />
          {i < stages.length - 1 && (
            <Trace
              lit={s.status === "done"}
              live={s.status === "done" && stages[i + 1].status === "active"}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function StageNode({ stage }: { stage: Stage }) {
  const { status, label } = stage;
  return (
    <div className="relative flex shrink-0 flex-col items-center gap-2">
      <span
        className={cn(
          "h-3.5 w-3.5 rotate-45 border border-black",
          "shadow-[inset_0_1px_0_0_var(--color-seam-light)]",
          status === "done" && "bg-gradient-to-b from-phosphor to-phosphor-deep",
          status === "active" &&
            "animate-pulse bg-gradient-to-b from-phosphor to-phosphor-deep shadow-[0_0_8px_0_var(--color-phosphor)]",
          status === "pending" && "bg-gradient-to-b from-plate-2 to-well",
          status === "error" && "bg-gradient-to-b from-oxide to-oxide-deep",
        )}
      />
      <span
        className={cn(
          "label absolute top-6 whitespace-nowrap text-[0.625rem]",
          status === "pending" ? "text-paper-faint" : "text-paper-dim",
          status === "active" && "text-phosphor",
        )}
      >
        {label}
      </span>
    </div>
  );
}

function Trace({ lit, live }: { lit: boolean; live: boolean }) {
  return (
    <div className="relative mx-1 h-[2px] flex-1 overflow-hidden bg-black">
      <div
        className={cn(
          "absolute inset-0",
          lit ? "bg-phosphor-deep" : "bg-[var(--color-plate-2)]",
        )}
      />
      {live && (
        <div className="absolute inset-y-0 left-0 w-1/3 animate-[pulseTrace_1.1s_linear_infinite] bg-gradient-to-r from-transparent via-phosphor to-transparent" />
      )}
    </div>
  );
}
