import { NextResponse } from "next/server";
import { z } from "zod";
import { getCategory } from "@/lib/categories";
import { listRuns, startRun } from "@/lib/pipeline/store";
import type { FieldDef, Target } from "@/lib/types";

/** GET /api/runs — newest-first list of past runs (history + home recents). */
export async function GET() {
  return NextResponse.json(listRuns());
}

const fieldSchema = z.object({
  key: z.string().optional(),
  label: z.string().min(1),
  canonical: z.boolean().optional(),
});

const bodySchema = z.object({
  target: z.string().min(1),
  categoryId: z.string().min(1),
  // The exact fields the user chose (canonical suggestions + typed customs).
  fields: z.array(fieldSchema).min(1),
  sourceIds: z.array(z.string()).min(1),
  biasProfile: z.string().optional(),
  // Advanced search (date range, YYYY-MM-DD) — applies to web/Tavily sources.
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  // Specific sites to include (own search) / exclude (0 weight) from open web.
  includeSites: z.array(z.string()).optional(),
  excludeSites: z.array(z.string()).optional(),
});

const slug = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** POST /api/runs — start a single-target read. Returns the run id to poll. */
export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const {
    target,
    categoryId,
    fields: chosen,
    sourceIds,
    biasProfile,
    startDate,
    endDate,
    includeSites,
    excludeSites,
  } = parsed.data;

  const category = getCategory(categoryId);
  if (!category) {
    return NextResponse.json({ error: "Unknown category" }, { status: 400 });
  }

  const fields: FieldDef[] = chosen.map((f) => ({
    key: f.key ?? slug(f.label),
    label: f.label,
    canonical: f.canonical ?? false,
  }));

  const targetObj: Target = {
    id: crypto.randomUUID(),
    name: target,
    categoryId,
  };

  const searchOptions =
    startDate || endDate || includeSites?.length || excludeSites?.length
      ? { startDate, endDate, includeSites, excludeSites }
      : undefined;

  const id = startRun({
    target: targetObj,
    category,
    fields,
    sourceIds,
    biasProfile,
    searchOptions,
  });

  return NextResponse.json({ id });
}
