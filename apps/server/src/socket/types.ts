import type { PlayerId } from "@card-32/engine";
import type { ClientToServerEvents, ServerToClientEvents } from "@card-32/protocol";
import type { Server, Socket } from "socket.io";

export interface SocketData {
  /** Set by the auth middleware from the session token. Never from a payload. */
  playerId: PlayerId;
}

type NoServerEvents = Record<string, never>;

export type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerEvents,
  SocketData
>;
export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerEvents,
  SocketData
>;

/** Socket.IO room that holds a player's live socket. */
export const playerChannel = (playerId: PlayerId) => `player:${playerId}`;

/** Socket.IO room of rooms-list and global chat subscribers. */
export const LOBBY_CHANNEL = "lobby";
