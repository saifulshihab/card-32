import type { PlayerId } from "@card-32/engine";
import { RATE_LIMITS, type RateLimitClass } from "@card-32/protocol";
import type { Clock } from "../clock";

interface Window {
  startedAt: number;
  count: number;
}

/** Fixed-window counter per player and rate-limit class. See docs/ARCHITECTURE.md §6.8. */
export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly clock: Clock,
    private readonly limits: Record<
      RateLimitClass,
      { max: number; windowMs: number }
    > = RATE_LIMITS,
  ) {}

  /** Records one event. Returns false if the player is over the limit for this class. */
  take(playerId: PlayerId, rateClass: RateLimitClass): boolean {
    const { max, windowMs } = this.limits[rateClass];
    const key = `${playerId}:${rateClass}`;
    const now = this.clock.now();
    const window = this.windows.get(key);

    if (window === undefined || now - window.startedAt >= windowMs) {
      this.windows.set(key, { startedAt: now, count: 1 });
      return true;
    }
    window.count += 1;
    return window.count <= max;
  }

  forget(playerId: PlayerId): void {
    for (const rateClass of Object.keys(this.limits))
      this.windows.delete(`${playerId}:${rateClass}`);
  }
}
