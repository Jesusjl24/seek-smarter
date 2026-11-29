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
    for (const key of keys)
      this.failures.set(key, [...this.recent(key), this.now()]);
  }

  succeed(keys: string[]) {
    for (const key of keys) this.failures.delete(key);
  }
}
