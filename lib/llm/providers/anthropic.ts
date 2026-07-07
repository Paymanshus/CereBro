import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { LLMProvider, Role, StructuredRequest } from "@/lib/llm/provider";

/**
 * Anthropic doesn't speak the OpenAI shape, so it gets its own provider behind
 * the same interface — proof the abstraction isn't just "OpenAI with a different
 * URL." Structured output comes from a forced tool call (the most reliable way
 * to get schema-valid JSON from Claude), with prompt caching on the system text.
 */
export interface AnthropicConfig {
  apiKey: string;
  models: Record<Role, string>;
}

export function createAnthropicProvider(cfg: AnthropicConfig): LLMProvider {
  const client = new Anthropic({ apiKey: cfg.apiKey });

  return {
    name: "anthropic",
    async structured<T>(req: StructuredRequest<T>): Promise<T> {
      const inputSchema = z.toJSONSchema(req.schema, {
        target: "draft-2020-12",
      }) as Anthropic.Tool.InputSchema;

      const msg = await client.messages.create({
        model: cfg.models[req.role],
        max_tokens: req.maxTokens ?? 4096,
        temperature: req.temperature ?? 0.2,
        system: [
          { type: "text", text: req.system, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: req.prompt }],
        tools: [
          {
            name: req.schemaName,
            description: req.description ?? "Emit the structured result.",
            input_schema: inputSchema,
          },
        ],
        tool_choice: { type: "tool", name: req.schemaName },
      });

      const block = msg.content.find((b) => b.type === "tool_use");
      if (!block || block.type !== "tool_use") {
        throw new Error("Anthropic did not return a tool call.");
      }
      return req.schema.parse(block.input);
    },
  };
}
