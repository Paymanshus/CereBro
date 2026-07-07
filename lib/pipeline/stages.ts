import type { Stage } from "@/components/ui/SignalGraph";
import type { RunStatus } from "@/lib/types";

/** The visible pipeline stages, in order, with their driving statuses. */
export const STAGE_DEFS: { key: string; label: string; statuses: RunStatus[] }[] =
  [
    { key: "plan", label: "plan", statuses: ["queued", "planning"] },
    { key: "links", label: "links", statuses: ["gathering"] },
    { key: "opinions", label: "opinions", statuses: ["extracting"] },
    { key: "cluster", label: "cluster", statuses: ["clustering"] },
    { key: "tag", label: "tag", statuses: ["tagging"] },
    { key: "score", label: "score", statuses: ["scoring"] },
    { key: "synth", label: "synth", statuses: ["synthesizing"] },
  ];

const RANK: RunStatus[] = [
  "queued",
  "planning",
  "gathering",
  "extracting",
  "clustering",
  "tagging",
  "scoring",
  "synthesizing",
  "done",
];

/** Map a live RunStatus to per-stage done/active/pending for the SignalGraph. */
export function statusToStages(status: RunStatus): Stage[] {
  if (status === "error") {
    return STAGE_DEFS.map((s) => ({ key: s.key, label: s.label, status: "error" }));
  }
  const current = RANK.indexOf(status);
  return STAGE_DEFS.map((s) => {
    const stageRank = RANK.indexOf(s.statuses[0]);
    const last = RANK.indexOf(s.statuses[s.statuses.length - 1]);
    const done = status === "done" || current > last;
    const active = current >= stageRank && current <= last;
    return {
      key: s.key,
      label: s.label,
      status: done ? "done" : active ? "active" : "pending",
    };
  });
}
