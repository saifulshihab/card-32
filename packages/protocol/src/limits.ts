// Limits and timings shared by server and client. See docs/ARCHITECTURE.md §6.1, §6.2, §6.8.
import {
  DECK_SIZE,
  MAX_BID,
  MAX_HANDS_PER_MATCH,
  MIN_BID,
  MIN_HANDS_PER_MATCH,
} from "@card-32/engine";

export const NICKNAME = { minLength: 3, maxLength: 12, pattern: /^[A-Za-z0-9_]+$/ } as const;

/** Server-generated room codes use an alphabet without look-alike characters (no 0/O, 1/I/L). */
export const ROOM_CODE = { length: 6, alphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789" } as const;

export const CHAT = { maxLength: 300, historySize: 50 } as const;

export const BID = { min: MIN_BID, max: MAX_BID } as const;
export const CARD = { min: 1, max: DECK_SIZE } as const;

export const REVEAL_DELAY_MS = { min: 1000, max: 5000, step: 500, default: 2000 } as const;
export const HANDS_PER_MATCH = {
  min: MIN_HANDS_PER_MATCH,
  max: MAX_HANDS_PER_MATCH,
  default: 5,
} as const;

export const TIMING = {
  /** How long the client waits for an acknowledgement before treating a request as failed. */
  ackTimeoutMs: 5_000,
  joinRequestTtlMs: 30_000,
  disconnectGraceMs: 60_000,
  handSummaryMs: 8_000,
  /** Minimum gap between rooms-list broadcasts. */
  lobbyBroadcastIntervalMs: 500,
} as const;

/** Each class allows `max` events per `windowMs`, per session. */
export const RATE_LIMITS = {
  chat: { max: 5, windowMs: 5_000 },
  action: { max: 10, windowMs: 1_000 },
} as const;

/** `POST /sessions` requests allowed per IP address per minute. */
export const SESSION_CREATE_PER_MINUTE = 10;

/** Socket.IO `maxHttpBufferSize`. */
export const MAX_PAYLOAD_BYTES = 16 * 1024;
