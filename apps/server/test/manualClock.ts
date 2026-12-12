import type { Cancel, Clock } from "../src/clock";

/** A clock that only moves when a test calls `advance`. Timers fire in time order. */
export class ManualClock implements Clock {
  private time = 1_700_000_000_000;
  private nextId = 0;
  private readonly timers = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.time;
  }

  schedule(callback: () => void, delayMs: number): Cancel {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + Math.max(0, delayMs), callback });
    return () => {
      this.timers.delete(id);
    };
  }

  /** Moves time forward, running every timer that falls due, including ones scheduled meanwhile. */
  advance(ms: number): void {
    const target = this.time + ms;
    for (;;) {
      let dueId: number | null = null;
      let dueAt = Number.POSITIVE_INFINITY;
      for (const [id, timer] of this.timers) {
        if (timer.at <= target && timer.at < dueAt) {
          dueId = id;
          dueAt = timer.at;
        }
      }
      if (dueId === null) break;
      const timer = this.timers.get(dueId);
      this.timers.delete(dueId);
      this.time = dueAt;
      timer?.callback();
    }
    this.time = target;
  }

  get pendingTimers(): number {
    return this.timers.size;
  }
}
