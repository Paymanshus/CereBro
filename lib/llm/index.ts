import type { LLMProvider } from "@/lib/llm/provider";
import { createOpenAICompatProvider } from "@/lib/llm/providers/openai-compat";
import { createAnthropicProvider } from "@/lib/llm/providers/anthropic";
import { GEMINI_RATE_LIMITS } from "@/lib/llm/config";

export type { LLMProvider, StructuredRequest, Role } from "@/lib/llm/provider";

const env = (k: string): string | undefined => process.env[k]?.trim() || undefined;

/** Build a model fallback chain: the chosen primary, then de-duped fallbacks. */
const chain = (primary: string, ...fallbacks: string[]): string[] => [
  ...new Set([primary, ...fallbacks]),
];

/**
 * The one place provider choice lives. `LLM_PROVIDER` selects the backend;
 * sensible per-provider model defaults mean you usually only set the provider
 * and its key. Priority order for support: gemini → openrouter → openai →
 * anthropic. Adding a provider = one case here (and, only if it isn't
 * OpenAI-compatible, a new file under providers/).
 */
function buildProvider(): LLMProvider {
  const which = (env("LLM_PROVIDER") ?? "gemini").toLowerCase();

  switch (which) {
    case "gemini":
    case "google": {
      const apiKey =
        env("GEMINI_API_KEY") ?? env("GOOGLE_API_KEY") ?? env("LLM_API_KEY");
      if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");
      return createOpenAICompatProvider({
        name: "gemini",
        baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
        apiKey,
        models: {
          // Primary then fallback: if 3.5-flash is rate-limited/overloaded, the
          // provider retries it, then drops to 2.5-flash (separate quota).
          fast: chain(env("LLM_MODEL_FAST") ?? "gemini-3.5-flash", "gemini-2.5-flash"),
          smart: chain(env("LLM_MODEL_SMART") ?? "gemini-3.5-flash", "gemini-2.5-flash"),
        },
        rateLimits: GEMINI_RATE_LIMITS,
      });
    }

    case "openrouter": {
      const apiKey = env("OPENROUTER_API_KEY") ?? env("LLM_API_KEY");
      if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set.");
      return createOpenAICompatProvider({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey,
        models: {
          fast: chain(env("LLM_MODEL_FAST") ?? "google/gemini-2.5-flash"),
          smart: chain(env("LLM_MODEL_SMART") ?? "google/gemini-2.5-pro"),
        },
        headers: {
          "HTTP-Referer": env("OPENROUTER_SITE_URL") ?? "https://cerebro.local",
          "X-Title": "CereBro",
        },
      });
    }

    case "openai": {
      const apiKey = env("OPENAI_API_KEY") ?? env("LLM_API_KEY");
      if (!apiKey) throw new Error("OPENAI_API_KEY is not set.");
      return createOpenAICompatProvider({
        name: "openai",
        // OPENAI_BASE_URL doubles as the escape hatch for any other
        // OpenAI-compatible vendor (Groq, Together, a local server, …).
        baseURL: env("OPENAI_BASE_URL") ?? "https://api.openai.com/v1",
        apiKey,
        models: {
          fast: chain(env("LLM_MODEL_FAST") ?? "gpt-4o-mini"),
          smart: chain(env("LLM_MODEL_SMART") ?? "gpt-4o"),
        },
      });
    }

    case "anthropic":
    case "claude": {
      const apiKey = env("ANTHROPIC_API_KEY") ?? env("LLM_API_KEY");
      if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
      return createAnthropicProvider({
        apiKey,
        models: {
          fast: env("LLM_MODEL_FAST") ?? "claude-haiku-4-5-20251001",
          smart: env("LLM_MODEL_SMART") ?? "claude-sonnet-4-6",
        },
      });
    }

    default:
      throw new Error(
        `Unknown LLM_PROVIDER "${which}". Use gemini | openrouter | openai | anthropic.`,
      );
  }
}

let cached: LLMProvider | undefined;

/** The active LLM provider, built once from env on first use. */
export function getLLM(): LLMProvider {
  return (cached ??= buildProvider());
}
