// Shapes the server sends. The server builds these, so they are plain types, not schemas.
import type { MatchView, PlayerId, Seat } from "@card-32/engine";
import type { RoomSettings } from "./schemas";

export type RoomStatus = "lobby" | "playing";

/** A room as shown in the public list. Deliberately contains no player IDs. */
export interface RoomSummary {
  readonly code: string;
  readonly hostNickname: string;
  readonly playerCount: number;
  readonly status: RoomStatus;
  readonly autoAccept: boolean;
}

export interface MemberView {
  readonly playerId: PlayerId;
  readonly nickname: string;
  readonly seat: Seat;
  readonly connected: boolean;
}

/** Everything one member may know about their room. Sent whole on every change. */
export interface RoomView {
  readonly code: string;
  /** Increases on every change; clients ignore a view older than the one they hold. */
  readonly version: number;
  readonly status: RoomStatus;
  readonly hostId: PlayerId;
  readonly youAreHost: boolean;
  readonly settings: RoomSettings;
  readonly members: readonly MemberView[];
  /** Built by the engine's `viewFor`: contains only this member's own hand. */
  readonly match: MatchView | null;
}

export interface SessionInfo {
  readonly playerId: PlayerId;
  readonly nickname: string;
  /** Set when the session is already in a room, e.g. after a page refresh. */
  readonly roomCode: string | null;
}

export type ChatScope = "global" | "room";

export interface ChatMessage {
  readonly id: string;
  readonly scope: ChatScope;
  /** Filled in by the server from the sender's session. */
  readonly from: { readonly playerId: PlayerId; readonly nickname: string };
  readonly text: string;
  /** ISO 8601. */
  readonly sentAt: string;
}

export interface JoinRequestNotice {
  readonly requestId: string;
  readonly nickname: string;
  /** ISO 8601. */
  readonly expiresAt: string;
}

export type JoinRequestOutcome =
  | { readonly status: "joined"; readonly code: string }
  | { readonly status: "pending"; readonly requestId: string; readonly expiresAt: string };

export type JoinResultStatus = "accepted" | "rejected" | "expired";

export type RemovedReason = "kicked" | "timeout" | "closed";

export type NoticeKind = "info" | "success" | "warning";
