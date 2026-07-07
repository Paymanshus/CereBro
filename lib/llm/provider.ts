import type { z } from "zod";

/**
 * Provider-agnostic LLM contract. Everything CereBro needs from a model is one
 * call: given a system + prompt and a Zod schema, return a validated object.
 *
 * Roles are intent, not model ids — the active provider maps them to concrete
 * models. `fast` = high-volume cheap work (clustering/tagging); `smart` = the
 * one-shot synthesis. Swapping providers (gemini → openrouter → openai → …)
 * changes only `lib/llm/index.ts`; no caller changes.
 */
export type Role = "fast" | "smart";

/** A non-fatal event a provider may report mid-call (e.g. it switched models). */
export interface LLMNotice {
  type: "model-fallback";
  from: string;
  to: string;
  message: string;
}

export interface StructuredRequest<T> {
  role: Role;
  system: string;
  prompt: string;
  /** The shape to return. Output is parsed and validated against this. */
  schema: z.ZodType<T>;
  /** Short identifier (e.g. "claims") — used as the tool/schema name. */
  schemaName: string;
  description?: string;
  temperature?: number;
  maxTokens?: number;
  /** Called when the provider falls back to a different model, etc. */
  onNotice?: (notice: LLMNotice) => void;
}

export interface LLMProvider {
  readonly name: string;
  structured<T>(req: StructuredRequest<T>): Promise<T>;
}
