// Anonymous sessions: the only source of a player's identity. See docs/ARCHITECTURE.md §6.1.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { PlayerId } from "@card-32/engine";
import type { Cancel, Clock } from "./clock";

export interface Session {
  readonly playerId: PlayerId;
  nickname: string;
  readonly tokenHash: string;
  /** The room this player is a member of. */
  roomCode: string | null;
  /** A join request waiting for a host's answer. */
  pendingJoin: { readonly code: string; readonly requestId: string } | null;
  /** The one live socket for this session, if any. */
  socketId: string | null;
  lastSeenAt: number;
}

export const SESSION_IDLE_TTL_MS = 30 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export class SessionStore {
  private readonly byPlayerId = new Map<PlayerId, Session>();
  private readonly byTokenHash = new Map<string, PlayerId>();
  private cancelSweep: Cancel | null = null;

  constructor(
    private readonly clock: Clock,
    private readonly onExpire: (session: Session) => void = () => {},
  ) {}

  /** Returns the secret token once; only its hash is kept. */
  create(nickname: string): { session: Session; token: string } {
    const token = randomBytes(32).toString("base64url");
    const session: Session = {
      playerId: randomUUID(),
      nickname,
      tokenHash: hashToken(token),
      roomCode: null,
      pendingJoin: null,
      socketId: null,
      lastSeenAt: this.clock.now(),
    };
    this.byPlayerId.set(session.playerId, session);
    this.byTokenHash.set(session.tokenHash, session.playerId);
    return { session, token };
  }

  findByToken(token: unknown): Session | null {
    if (typeof token !== "string" || token.length === 0 || token.length > 200) return null;
    const playerId = this.byTokenHash.get(hashToken(token));
    return playerId === undefined ? null : (this.byPlayerId.get(playerId) ?? null);
  }

  get(playerId: PlayerId): Session | null {
    return this.byPlayerId.get(playerId) ?? null;
  }

  /** Ends a session at once (sign out): its token stops working. */
  delete(playerId: PlayerId): void {
    const session = this.byPlayerId.get(playerId);
    if (!session) return;
    this.byPlayerId.delete(playerId);
    this.byTokenHash.delete(session.tokenHash);
    this.onExpire(session);
  }

  get size(): number {
    return this.byPlayerId.size;
  }

  /** Deletes sessions with no socket, room or join request that have been idle past the TTL. */
  sweep(): void {
    const cutoff = this.clock.now() - SESSION_IDLE_TTL_MS;
    for (const session of this.byPlayerId.values()) {
      const idle =
        session.socketId === null && session.roomCode === null && session.pendingJoin === null;
      if (idle && session.lastSeenAt <= cutoff) {
        this.byPlayerId.delete(session.playerId);
        this.byTokenHash.delete(session.tokenHash);
        this.onExpire(session);
      }
    }
  }

  startSweeping(): void {
    const tick = () => {
      this.sweep();
      this.cancelSweep = this.clock.schedule(tick, SWEEP_INTERVAL_MS);
    };
    this.cancelSweep = this.clock.schedule(tick, SWEEP_INTERVAL_MS);
  }

  stop(): void {
    this.cancelSweep?.();
    this.cancelSweep = null;
  }
}
