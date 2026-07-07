import type { RateLimitConfig } from "@/lib/llm/config";

export class RateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAt?: number,
  ) {
    super(message);
    this.name = "RateLimitError";
  }
}

const sleep = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

interface Hit {
  t: number;
  tokens: number;
}

/**
 * In-memory sliding-window limiter for one model's quota. Enforces:
 *   - requests/minute and tokens/minute → waits for the window to free up
 *   - requests/day                      → throws (waiting could be hours)
 * State is per-process (fine for local / single-node dev). The production swap
 * is a shared store (Redis/Upstash) behind this same `acquire`/`record` pair;
 * callers don't change.
 */
export class RateLimiter {
  private minute: Hit[] = [];
  private day: number[] = [];
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly cfg: RateLimitConfig,
    private readonly label: string,
  ) {}

  /** Reserve one request slot, waiting on the per-minute window as needed. */
  async acquire(estimatedTokens: number): Promise<void> {
    // Serialize reservations so concurrent callers can't both pass the check.
    const next = this.tail.then(() => this.reserve(estimatedTokens));
    this.tail = next.catch(() => undefined);
    return next;
  }

  /** Reconcile the reservation with the model's reported token usage. */
  record(actualTokens: number): void {
    const last = this.minute[this.minute.length - 1];
    if (last && actualTokens > 0) last.tokens = actualTokens;
  }

  private async reserve(estimatedTokens: number): Promise<void> {
    this.prune();
    if (this.day.length >= this.cfg.rpd) {
      const retryAt = this.day[0] + 86_400_000;
      throw new RateLimitError(
        `${this.label}: daily cap of ${this.cfg.rpd} requests reached. Resets around ${new Date(retryAt).toLocaleString()}.`,
        retryAt,
      );
    }
    for (let guard = 0; ; guard++) {
      this.prune();
      const reqs = this.minute.length;
      const tokens = this.minute.reduce((s, h) => s + h.tokens, 0);
      if (reqs < this.cfg.rpm && tokens + estimatedTokens <= this.cfg.tpm) break;
      if (guard > 120) {
        throw new RateLimitError(
          `${this.label}: could not get a slot within the per-minute window.`,
        );
      }
      const oldest = this.minute[0]?.t ?? Date.now();
      await sleep(oldest + 60_000 - Date.now() + 50);
    }
    const now = Date.now();
    this.minute.push({ t: now, tokens: estimatedTokens });
    this.day.push(now);
  }

  private prune(): void {
    const now = Date.now();
    this.minute = this.minute.filter((h) => now - h.t < 60_000);
    this.day = this.day.filter((t) => now - t < 86_400_000);
  }
}

const cache = new Map<string, RateLimiter>();

/** Get (or create) the shared limiter for a `provider:model` key. */
export function getRateLimiter(
  key: string,
  cfg: RateLimitConfig,
): RateLimiter {
  let limiter = cache.get(key);
  if (!limiter) {
    limiter = new RateLimiter(cfg, key);
    cache.set(key, limiter);
  }
  return limiter;
}

/** Cheap token estimate (~4 chars/token) for when usage isn't yet known. */
export function estimateTokens(...parts: string[]): number {
  const chars = parts.reduce((n, p) => n + p.length, 0);
  return Math.ceil(chars / 4);
}
