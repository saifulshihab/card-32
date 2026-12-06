import type { PlayerId } from "@card-32/engine";
import type { ServerToClientEvents } from "@card-32/protocol";

export type ServerEvent = keyof ServerToClientEvents;
export type ServerEventArgs<E extends ServerEvent> = Parameters<ServerToClientEvents[E]>;

/**
 * How the game logic talks to clients. Rooms address players individually, never through a
 * shared broadcast, so each player only ever receives what was built for them.
 */
export interface Notifier {
  toPlayer<E extends ServerEvent>(playerId: PlayerId, event: E, ...args: ServerEventArgs<E>): void;
  /** Everyone who has subscribed to the rooms list (and global chat). */
  toLobby<E extends ServerEvent>(event: E, ...args: ServerEventArgs<E>): void;
}

/** Minimal logger interface; satisfied by Fastify's pino logger. */
export interface Logger {
  error(details: object, message: string): void;
  info(details: object, message: string): void;
}
