import { type MatchState, type PlayerId, SEATS, type Seat, seatOf, viewFor } from "@card-32/engine";
import type {
  JoinRequestNotice,
  RoomSettings,
  RoomStatus,
  RoomSummary,
  RoomView,
} from "@card-32/protocol";
import type { ChatLog } from "../chat";
import type { Cancel } from "../clock";

export interface Member {
  readonly playerId: PlayerId;
  readonly nickname: string;
  readonly seat: Seat;
  connected: boolean;
  /** Set while disconnected: removes the member when the grace period ends. */
  cancelGrace: Cancel | null;
}

export interface JoinRequest {
  readonly requestId: string;
  readonly playerId: PlayerId;
  readonly nickname: string;
  readonly expiresAt: number;
  readonly cancelExpiry: Cancel;
}

export interface Room {
  readonly code: string;
  /** Bumped on every change that is sent to members. */
  version: number;
  hostId: PlayerId;
  settings: RoomSettings;
  readonly members: Map<PlayerId, Member>;
  status: RoomStatus;
  /** The running match, or the last completed one (for its standings) until someone new joins. */
  match: MatchState | null;
  readonly joinRequests: Map<string, JoinRequest>;
  readonly chat: ChatLog;
  /** Every pending timer of this room, so they can all be cancelled when it is deleted. */
  readonly timers: Set<Cancel>;
}

export const membersBySeat = (room: Room): Member[] =>
  [...room.members.values()].sort((a, b) => a.seat - b.seat);

export function lowestFreeSeat(room: Room): Seat | null {
  const taken = new Set([...room.members.values()].map((m) => m.seat));
  return SEATS.find((seat) => !taken.has(seat)) ?? null;
}

/** The next member clockwise from `seat`. */
export function nextMemberClockwise(room: Room, seat: Seat): Member | null {
  const bySeat = new Map([...room.members.values()].map((m) => [m.seat, m]));
  for (let step = 1; step < SEATS.length; step += 1) {
    const member = bySeat.get(((seat + step) % SEATS.length) as Seat);
    if (member) return member;
  }
  return null;
}

export function buildRoomView(room: Room, playerId: PlayerId): RoomView {
  const inMatch = room.match !== null && seatOf(room.match.seats, playerId) !== null;
  return {
    code: room.code,
    version: room.version,
    status: room.status,
    hostId: room.hostId,
    youAreHost: room.hostId === playerId,
    settings: { ...room.settings },
    members: membersBySeat(room).map((m) => ({
      playerId: m.playerId,
      nickname: m.nickname,
      seat: m.seat,
      connected: m.connected,
    })),
    // The engine's per-player projection: the only route match data takes to a client.
    match: room.match !== null && inMatch ? viewFor(room.match, playerId) : null,
  };
}

export const buildSummary = (room: Room): RoomSummary => ({
  code: room.code,
  hostNickname: room.members.get(room.hostId)?.nickname ?? "",
  playerCount: room.members.size,
  status: room.status,
  autoAccept: room.settings.autoAcceptJoinRequests,
});

export const buildJoinRequestNotice = (request: JoinRequest): JoinRequestNotice => ({
  requestId: request.requestId,
  nickname: request.nickname,
  expiresAt: new Date(request.expiresAt).toISOString(),
});
