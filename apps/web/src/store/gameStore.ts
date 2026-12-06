// The client's copy of what the server has told it. Written only by the network layer;
// components read from it with selectors. The client never edits room or match state itself.
import type {
  ChatMessage,
  ChatScope,
  JoinRequestNotice,
  RoomSummary,
  RoomView,
  SessionInfo,
} from "@card-32/protocol";
import { create } from "zustand";

export type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting";

export interface OutgoingJoin {
  readonly code: string;
  readonly requestId: string;
  readonly expiresAt: string;
}

export interface GameState {
  session: SessionInfo | null;
  connection: ConnectionStatus;
  /** Another tab took over this session. */
  replaced: boolean;
  rooms: readonly RoomSummary[];
  room: RoomView | null;
  /** Requests waiting for this player's answer, as host. */
  joinRequests: readonly JoinRequestNotice[];
  /** This player's own request waiting for a host. */
  outgoingJoin: OutgoingJoin | null;
  chat: Record<ChatScope, readonly ChatMessage[]>;
}

export const CHAT_KEEP = 100;

export const initialState: GameState = {
  session: null,
  connection: "idle",
  replaced: false,
  rooms: [],
  room: null,
  joinRequests: [],
  outgoingJoin: null,
  chat: { global: [], room: [] },
};

export const useGame = create<GameState>()(() => initialState);

// ─── State transitions (pure, so they can be tested without a socket) ─────────────────────

/** A newer view replaces the old one; an older view of the same room is ignored. */
export function receiveRoom(state: GameState, view: RoomView): Partial<GameState> {
  const current = state.room;
  if (current && current.code === view.code && view.version < current.version) return {};
  const enteredNewRoom = current?.code !== view.code;
  return {
    room: view,
    session: state.session ? { ...state.session, roomCode: view.code } : null,
    outgoingJoin: null,
    ...(enteredNewRoom ? { chat: { ...state.chat, room: [] }, joinRequests: [] } : {}),
    ...(view.youAreHost ? {} : { joinRequests: [] }),
  };
}

export function leaveRoom(state: GameState): Partial<GameState> {
  return {
    room: null,
    session: state.session ? { ...state.session, roomCode: null } : null,
    joinRequests: [],
    chat: { ...state.chat, room: [] },
  };
}

export function receiveChat(state: GameState, message: ChatMessage): Partial<GameState> {
  const list = [...state.chat[message.scope], message].slice(-CHAT_KEEP);
  return { chat: { ...state.chat, [message.scope]: list } };
}

export function receiveJoinRequest(
  state: GameState,
  request: JoinRequestNotice,
): Partial<GameState> {
  const others = state.joinRequests.filter((r) => r.requestId !== request.requestId);
  return { joinRequests: [...others, request] };
}

export function resolveJoinRequest(state: GameState, requestId: string): Partial<GameState> {
  return { joinRequests: state.joinRequests.filter((r) => r.requestId !== requestId) };
}

/** Clears everything tied to the session, e.g. after it expired on the server. */
export const signedOut = (): Partial<GameState> => ({ ...initialState });
