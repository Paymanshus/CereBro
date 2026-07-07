import { NextResponse } from "next/server";
import { getRunRecord } from "@/lib/pipeline/store";

/** GET /api/runs/:id — current status, events, and (when done) the full run. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const record = getRunRecord(id);
  if (!record) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    id: record.id,
    status: record.run.status,
    events: record.events,
    run: record.run.status === "done" ? record.run : null,
  });
}
