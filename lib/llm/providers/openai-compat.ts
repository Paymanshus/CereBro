import type {
  LLMProvider,
  Role,
  StructuredRequest,
} from "@/lib/llm/provider";
import { extractJson, toProviderJsonSchema } from "@/lib/llm/json-schema";
import type { RateLimits } from "@/lib/llm/config";
import {
  RateLimitError,
  estimateTokens,
  getRateLimiter,
} from "@/lib/llm/rate-limit";

/**
 * One provider for the entire OpenAI-compatible world. Gemini (via its
 * `/v1beta/openai` endpoint), OpenRouter, OpenAI, Groq, Together, and most
 * others all speak `POST /chat/completions` — so they differ only by baseURL,
 * key, model ids, and headers. New OpenAI-compatible vendor = new config entry
 * in `lib/llm/index.ts`, not new code.
 *
 * Resilience policy (per the brief):
 *  - structured output: native `json_schema`, falling back to `json_object`.
 *  - per-minute rate limit / 5xx / timeout: RETRY THE SAME MODEL with backoff.
 *  - only after retries are exhausted (or immediately on a *daily* quota error)
 *    do we move to the next model in the role's fallback chain.
 *  - a successful fallback fires `req.onNotice` so the UI can footnote it.
 */
export interface OpenAICompatConfig {
  name: string;
  baseURL: string;
  apiKey: string;
  /** Per role, a fallback chain — index 0 is primary, rest are fallbacks. */
  models: Record<Role, string[]>;
  headers?: Record<string, string>;
  /** Per-model quotas; a model without an entry is not throttled. */
  rateLimits?: RateLimits;
}

type ResponseFormat =
  | { type: "json_object" }
  | {
      type: "json_schema";
      json_schema: { name: string; schema: Record<string, unknown>; strict: boolean };
    };

// How a failed call should be handled.
type FailureKind =
  | "transient" // retry same model (per-minute limit, 5xx, timeout)
  | "daily" // per-day quota — switching models is the only fix
  | "format" // bad structured-output request — try the other response_format
  | "fatal"; // auth/not-found/bad-request — give up

class CallError extends Error {
  constructor(
    readonly kind: FailureKind,
    message: string,
  ) {
    super(message);
    this.name = "CallError";
  }
}

const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 529]);
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 40_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Classify a non-OK response so we know whether to retry, switch, or stop. */
function classify(status: number, body: string): FailureKind {
  const text = body.toLowerCase();
  if (status === 429) {
    // The message text is the reliable signal Google gives for which quota hit.
    if (/per[\s-]?day|requests per day|quota.*day|daily/.test(text)) return "daily";
    return "transient"; // per-minute / per-token — wait it out
  }
  if (TRANSIENT_STATUS.has(status)) return "transient";
  if (
    (status === 400 || status === 422) &&
    /response_format|json_schema|schema|json/.test(text)
  ) {
    return "format";
  }
  return "fatal";
}

export function createOpenAICompatProvider(
  cfg: OpenAICompatConfig,
): LLMProvider {
  /** A single request attempt. Throws CallError on any non-success. */
  async function attempt(
    req: StructuredRequest<unknown>,
    model: string,
    body: string,
    estimate: number,
    limiter: ReturnType<typeof getRateLimiter> | undefined,
  ): Promise<string> {
    let res: Response;
    try {
      res = await fetch(`${cfg.baseURL}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${cfg.apiKey}`,
          ...cfg.headers,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (e) {
      throw new CallError(
        "transient",
        `${cfg.name}/${model}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    if (res.ok) {
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { total_tokens?: number };
      };
      limiter?.record(data.usage?.total_tokens ?? estimate);
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new CallError("fatal", `${cfg.name}/${model}: empty completion`);
      return content;
    }

    const errBody = await res.text().catch(() => "");
    throw new CallError(
      classify(res.status, errBody),
      `${cfg.name}/${model} ${res.status}: ${errBody.slice(0, 240)}`,
    );
  }

  /** Retry the SAME model on transient failures; surface everything else. */
  async function callWithRetries(
    req: StructuredRequest<unknown>,
    model: string,
    responseFormat: ResponseFormat,
  ): Promise<string> {
    const outputBudget = req.maxTokens ?? 4096;
    const limits = cfg.rateLimits?.[model];
    const limiter = limits
      ? getRateLimiter(`${cfg.name}:${model}`, limits)
      : undefined;
    const estimate = estimateTokens(req.system, req.prompt) + outputBudget;

    const augmentedSystem = req.system; // system already carries the schema
    const body = JSON.stringify({
      model,
      temperature: req.temperature ?? 0.2,
      max_tokens: outputBudget,
      response_format: responseFormat,
      messages: [
        { role: "system", content: augmentedSystem },
        { role: "user", content: req.prompt },
      ],
    });

    let last: CallError | undefined;
    for (let n = 1; n <= MAX_ATTEMPTS; n++) {
      // One quota slot per logical attempt; a client-side daily cap is its own
      // signal to switch models, so surface it as a "daily" CallError.
      try {
        await limiter?.acquire(estimate);
      } catch (e) {
        if (e instanceof RateLimitError) throw new CallError("daily", e.message);
        throw e;
      }
      try {
        return await attempt(req, model, body, estimate, limiter);
      } catch (e) {
        if (!(e instanceof CallError)) throw e;
        last = e;
        if (e.kind !== "transient" || n === MAX_ATTEMPTS) throw e;
        await sleep(2 ** (n - 1) * 1000 + Math.random() * 400); // ~1s, 2s
      }
    }
    throw last ?? new CallError("fatal", `${cfg.name}: ${model} failed`);
  }

  return {
    name: cfg.name,
    async structured<T>(req: StructuredRequest<T>): Promise<T> {
      const schema = toProviderJsonSchema(req.schema);
      // Schema is embedded in the system text so json_object mode (which carries
      // no schema of its own) still has the shape to follow.
      const system = `${req.system}

Return ONLY a single JSON object that matches this JSON Schema. No prose, no markdown fences.
JSON Schema:
${JSON.stringify(schema)}`;
      const enriched = { ...req, system } as StructuredRequest<T>;

      const formats: ResponseFormat[] = [
        { type: "json_schema", json_schema: { name: req.schemaName, schema, strict: false } },
        { type: "json_object" },
      ];

      const chain = cfg.models[req.role];
      let lastError: unknown;
      let switchReason: FailureKind | undefined;

      for (let mi = 0; mi < chain.length; mi++) {
        const model = chain[mi];
        try {
          for (let fi = 0; fi < formats.length; fi++) {
            try {
              const text = await callWithRetries(enriched, model, formats[fi]);
              let parsed: T;
              try {
                parsed = req.schema.parse(extractJson(text));
              } catch (pe) {
                throw new CallError(
                  "format",
                  `${cfg.name}/${model}: output failed validation (${pe instanceof Error ? pe.message : pe})`,
                );
              }
              if (mi > 0) {
                notifyFallback(req, chain[0], model, switchReason ?? "transient");
              }
              return parsed;
            } catch (e) {
              // Bad structured-output request: try the other format, same model.
              if (e instanceof CallError && e.kind === "format" && fi < formats.length - 1) {
                continue;
              }
              throw e;
            }
          }
          throw lastError instanceof Error ? lastError : new Error("unreachable");
        } catch (e) {
          lastError = e;
          const kind = e instanceof CallError ? e.kind : "fatal";
          const canFallback =
            (kind === "transient" || kind === "daily") && mi < chain.length - 1;
          if (!canFallback) throw e;
          switchReason = kind;
          console.warn(
            `[llm:${cfg.name}] ${model} ${kind} — falling back to ${chain[mi + 1]}. ${e instanceof Error ? e.message : ""}`,
          );
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new Error(`${cfg.name}: all models failed`);
    },
  };
}

function notifyFallback(
  req: StructuredRequest<unknown>,
  from: string,
  to: string,
  reason: FailureKind,
): void {
  const why = reason === "daily" ? "daily quota" : "rate limit/overload";
  req.onNotice?.({
    type: "model-fallback",
    from,
    to,
    message: `${from} hit ${why} — switched to ${to}`,
  });
}
