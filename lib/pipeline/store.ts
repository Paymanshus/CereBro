import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { Run, RunStatus } from "@/lib/types";
import { executeRead, type RunInput } from "@/lib/pipeline/run";

/**
 * Run store + runner — the swappable JobRunner.
 *
 * The hot map lives on `globalThis` because Next bundles route handlers and
 * server-component pages separately; a plain module-level Map would be a
 * *different* instance in each, so POST /api/runs and the /runs/[id] page would
 * never see the same record (the "no such run" bug). One process → one map.
 *
 * Every record is also written through to `.runs/<id>.json` so runs survive a
 * restart and power the history page. ponytail: fs store, single-process; the
 * same getRunRecord/startRun/listRuns interface swaps to Postgres later.
 */
export interface RunRecord {
  id: string;
  run: Run;
  events: { status: RunStatus; note?: string; at: number }[];
}

export interface RunSummary {
  id: string;
  target: string;
  status: RunStatus;
  overall?: number;
  createdAt: string;
}

const DIR = join(process.cwd(), ".runs");

const g = globalThis as typeof globalThis & {
  __cerebroRuns?: Map<string, RunRecord>;
};
const records = (g.__cerebroRuns ??= new Map<string, RunRecord>());

function persist(record: RunRecord): void {
  try {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, `${record.id}.json`), JSON.stringify(record));
  } catch {
    // fs unavailable (e.g. read-only serverless) — the map still serves the session.
  }
}

function load(id: string): RunRecord | undefined {
  try {
    return JSON.parse(
      readFileSync(join(DIR, `${id}.json`), "utf8"),
    ) as RunRecord;
  } catch {
    return undefined;
  }
}

export function getRunRecord(id: string): RunRecord | undefined {
  const hot = records.get(id);
  if (hot) return hot;
  const cold = load(id); // survives a restart
  if (cold) records.set(id, cold);
  return cold;
}

/** Newest-first summary of every persisted run, for the history page + recents. */
export function listRuns(): RunSummary[] {
  let files: string[] = [];
  try {
    files = readdirSync(DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  const out: RunSummary[] = [];
  for (const f of files) {
    const rec = load(f.slice(0, -5));
    if (!rec) continue;
    out.push({
      id: rec.id,
      target: rec.run.target.name,
      status: rec.run.status,
      overall: (rec.run as Run & { overall?: number }).overall,
      createdAt: rec.run.createdAt,
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Kick off a read; returns the id immediately, work continues in background. */
export function startRun(input: RunInput): string {
  const id = crypto.randomUUID();
  const record: RunRecord = {
    id,
    events: [],
    run: {
      id,
      target: input.target,
      fields: input.fields,
      claims: [],
      biasProfile: input.biasProfile,
      status: "queued",
      createdAt: new Date().toISOString(),
    },
  };
  records.set(id, record);
  persist(record);

  const logDir = join(process.cwd(), "logs", "runs", id);
  void executeRead({ ...input, logDir }, (e) => {
    record.run.status = e.status;
    record.events.push({ ...e, at: Date.now() });
    persist(record); // write-through on every stage so a refresh/restart sees it
  })
    .then((result) => {
      record.run = { ...record.run, ...result, status: "done" };
      persist(record);
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      record.run.status = "error";
      record.events.push({ status: "error", note: msg, at: Date.now() });
      persist(record);
      try {
        mkdirSync(logDir, { recursive: true });
        writeFileSync(
          join(logDir, "error.json"),
          JSON.stringify({ error: msg, events: record.events }, null, 2),
        );
      } catch {
        // best-effort
      }
    });

  return id;
}
