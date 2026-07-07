import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extractJson, toProviderJsonSchema } from "@/lib/llm/json-schema";

describe("extractJson", () => {
  it("parses a plain JSON object", () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it("strips ```json fences", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("recovers an object embedded in prose", () => {
    expect(extractJson('Sure, here it is: {"a":1} — done')).toEqual({ a: 1 });
  });

  it("throws when there is no object", () => {
    expect(() => extractJson("no json here")).toThrow();
  });
});

describe("toProviderJsonSchema", () => {
  it("emits an object schema and drops meta keys", () => {
    const js = toProviderJsonSchema(z.object({ name: z.string() }));
    expect(js.$schema).toBeUndefined();
    expect(js.$id).toBeUndefined();
    expect(js.type).toBe("object");
    expect((js.properties as Record<string, unknown>).name).toBeDefined();
  });
});
