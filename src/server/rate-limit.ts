import { AppError } from "./errors";

const WINDOW_MS = 60_000;

/**
 * Sliding one-minute window per client, held in memory. The client key comes
 * from a proxy header that can be spoofed, so this only slows down accidental
 * hammering. UsageBudget is the hard cap.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  check(key: string, max: number): void {
    const cutoff = this.now() - WINDOW_MS;
    if (this.hits.size > 5000) {
      for (const [k, times] of this.hits) if (times[times.length - 1] <= cutoff) this.hits.delete(k);
    }
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= max) throw new AppError("rate_limited");
    recent.push(this.now());
    this.hits.set(key, recent);
  }
}
