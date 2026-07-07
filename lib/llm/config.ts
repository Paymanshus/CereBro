/**
 * LLM rate limits — dev-editable. Keyed by the exact model id the provider
 * sends on the wire. Numbers below are Gemini free-tier; raise them to match
 * your paid tier. A model with no entry here is not throttled by CereBro.
 */
export interface RateLimitConfig {
  /** Requests per minute. */
  rpm: number;
  /** Tokens per minute (input + output, best-effort estimate). */
  tpm: number;
  /** Requests per day. */
  rpd: number;
}

export type RateLimits = Record<string, RateLimitConfig>;

/** Gemini free-tier ceilings. Edit to your tier. */
export const GEMINI_RATE_LIMITS: RateLimits = {
  // Primary model — limits given by Google AI Studio for the free tier.
  "gemini-3.5-flash": { rpm: 5, tpm: 250_000, rpd: 20 },
  // Common alternates — adjust to your account's quota.
  "gemini-2.5-flash": { rpm: 10, tpm: 250_000, rpd: 250 },
  "gemini-2.5-pro": { rpm: 5, tpm: 250_000, rpd: 100 },
};
