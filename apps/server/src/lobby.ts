import { type RoomSummary, TIMING } from "@card-32/protocol";
import type { Cancel, Clock } from "./clock";
import type { Notifier } from "./notifier";

/**
 * Sends the rooms list to lobby subscribers when it changes, at most once per interval.
 * The first change after a quiet period goes out at once; changes during the interval
 * are coalesced into one send at its end.
 */
export class LobbyFeed {
  private lastSentAt = Number.NEGATIVE_INFINITY;
  private cancelPending: Cancel | null = null;

  constructor(
    private readonly clock: Clock,
    private readonly notifier: Notifier,
    private readonly summaries: () => RoomSummary[],
    private readonly intervalMs: number = TIMING.lobbyBroadcastIntervalMs,
  ) {}

  changed(): void {
    if (this.cancelPending !== null) return;
    const wait = this.lastSentAt + this.intervalMs - this.clock.now();
    if (wait <= 0) {
      this.send();
      return;
    }
    this.cancelPending = this.clock.schedule(() => {
      this.cancelPending = null;
      this.send();
    }, wait);
  }

  stop(): void {
    this.cancelPending?.();
    this.cancelPending = null;
  }

  private send(): void {
    this.lastSentAt = this.clock.now();
    this.notifier.toLobby("lobby:rooms", this.summaries());
  }
}
