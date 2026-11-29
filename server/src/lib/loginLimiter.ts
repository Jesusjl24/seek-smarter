/**
 * In-memory limiter for failed logins. Counts failures per key (email and client IP)
 * in a sliding window and blocks once the limit is reached. A successful login clears it.
 * Single-process only, which matches the single Railway instance this app runs on.
 */
export class LoginLimiter {
  private failures = new Map<string, number[]>();
  constructor(
    private readonly limit = 10,
    private readonly windowMs = 15 * 60 * 1000,
    private readonly now = () => Date.now(),
    private readonly maxKeys = 10_000,
  ) {}

  private recent(key: string) {
    const cutoff = this.now() - this.windowMs;
    const list = (this.failures.get(key) || []).filter((t) => t > cutoff);
    if (list.length) this.failures.set(key, list);
    else this.failures.delete(key);
    return list;
  }

  /** Seconds until another attempt is allowed, or 0 if allowed now. */
  retryAfter(keys: string[]): number {
    let wait = 0;
    for (const key of keys) {
      const list = this.recent(key);
      if (list.length >= this.limit)
        wait = Math.max(
          wait,
          Math.ceil((list[0] + this.windowMs - this.now()) / 1000),
        );
    }
    return wait;
  }

  fail(keys: string[]) {
    for (const key of keys) {
      const list = [...this.recent(key), this.now()];
      // Re-insert so the Map keeps keys in least-recently-failed order.
      this.failures.delete(key);
      this.failures.set(key, list);
    }
    // Cap memory: drop the least recently failed keys once the map is full.
    while (this.failures.size > this.maxKeys) {
      const oldest = this.failures.keys().next().value;
      if (oldest === undefined) break;
      this.failures.delete(oldest);
    }
  }

  /** Number of keys currently tracked (for tests and diagnostics). */
  get size() {
    return this.failures.size;
  }

  succeed(keys: string[]) {
    for (const key of keys) this.failures.delete(key);
  }
}

/**
 * The client IP for rate limiting. The proxy in front of the app (Railway) appends the
 * address it saw to `x-forwarded-for`, so the last entry is the one a client cannot forge;
 * earlier entries are whatever the client sent.
 */
export function clientIpFrom(forwardedFor: string | null | undefined): string {
  const parts = String(forwardedFor || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.at(-1) || "local";
}
