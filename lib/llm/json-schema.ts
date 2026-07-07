import { z } from "zod";

/**
 * Turn a Zod schema into a JSON Schema that's safe to hand to any provider's
 * structured-output mode. Zod 4 emits draft-2020-12; we strip the meta keys
 * (`$schema`, `$id`) that some providers reject and leave the rest intact.
 */
export function toProviderJsonSchema(
  schema: z.ZodType,
): Record<string, unknown> {
  const js = z.toJSONSchema(schema, {
    target: "draft-2020-12",
  }) as Record<string, unknown>;
  strip(js);
  return js;
}

function strip(node: unknown): void {
  if (Array.isArray(node)) {
    node.forEach(strip);
    return;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    delete o.$schema;
    delete o.$id;
    for (const value of Object.values(o)) strip(value);
  }
}

/**
 * Pull a JSON object out of a model response that may be wrapped in prose or
 * ```json fences. Belt-and-suspenders for providers whose JSON mode is loose.
 */
export function extractJson(text: string): unknown {
  const t = text.trim();
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : t).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(body.slice(start, end + 1));
    }
    throw new Error("No JSON object found in model response.");
  }
}
