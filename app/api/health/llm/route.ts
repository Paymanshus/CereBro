import { NextResponse } from "next/server";
import { z } from "zod";
import { getLLM } from "@/lib/llm";

export const dynamic = "force-dynamic";

/**
 * GET /api/health/llm — one tiny structured call to confirm the active provider
 * + key actually work. Open it in the browser after setting your key.
 */
export async function GET() {
  try {
    const llm = getLLM();
    const out = await llm.structured({
      role: "fast",
      system: "You are a health check. Reply only with the JSON asked for.",
      prompt: 'Return exactly {"pong":"pong"}.',
      schema: z.object({ pong: z.string() }),
      schemaName: "health",
      maxTokens: 256,
    });
    return NextResponse.json({ ok: true, provider: llm.name, result: out });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
