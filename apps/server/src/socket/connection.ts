// Socket lifecycle and the handler pipeline. See docs/ARCHITECTURE.md §6.1 and §6.7.
import {
  type Ack,
  ackError,
  ackOk,
  type ClientEventInput,
  type ClientEventName,
  clientEvents,
} from "@card-32/protocol";
import type { Clock } from "../clock";
import { AppError } from "../errors";
import type { Logger } from "../notifier";
import type { RoomService } from "../rooms/roomService";
import type { SessionStore } from "../sessions";
import type { Handler, Handlers } from "./handlers";
import type { RateLimiter } from "./rateLimiter";
import { type AppServer, type AppSocket, playerChannel } from "./types";

export interface ConnectionDeps {
  readonly sessions: SessionStore;
  readonly rooms: RoomService;
  readonly limiter: RateLimiter;
  readonly handlers: Handlers;
  readonly clock: Clock;
  readonly log: Logger;
}

const eventNames = Object.keys(clientEvents) as ClientEventName[];

export function attachSocketHandlers(io: AppServer, deps: ConnectionDeps): void {
  const { sessions, rooms, clock } = deps;

  // Identity is decided here, once, from the handshake token.
  io.use((socket, next) => {
    const auth = socket.handshake.auth as { token?: unknown } | undefined;
    const session = sessions.findByToken(auth?.token);
    if (!session) {
      next(new Error("UNAUTHENTICATED"));
      return;
    }
    socket.data.playerId = session.playerId;
    next();
  });

  io.on("connection", (socket) => {
    const session = sessions.get(socket.data.playerId);
    if (!session) {
      socket.disconnect(true);
      return;
    }

    // One live socket per session. Claim it before disconnecting the old socket, so the
    // old socket's disconnect handler sees it was replaced and does not start a grace period.
    const previousSocketId = session.socketId;
    session.socketId = socket.id;
    session.lastSeenAt = clock.now();
    if (previousSocketId !== null && previousSocketId !== socket.id) {
      const previous = io.sockets.sockets.get(previousSocketId);
      previous?.emit("session:replaced");
      previous?.disconnect(true);
    }

    void socket.join(playerChannel(session.playerId));
    socket.emit("session:ready", {
      playerId: session.playerId,
      nickname: session.nickname,
      roomCode: session.roomCode,
    });
    rooms.onConnect(session.playerId);

    for (const event of eventNames) register(socket, event, deps);

    socket.on("disconnect", () => {
      const current = sessions.get(socket.data.playerId);
      if (!current || current.socketId !== socket.id) return;
      current.socketId = null;
      current.lastSeenAt = clock.now();
      rooms.onDisconnect(current.playerId);
    });
  });
}

/**
 * The pipeline every client event goes through, in order:
 * ack present → session exists → rate limit → schema → handler → ack.
 */
function register<E extends ClientEventName>(
  socket: AppSocket,
  event: E,
  { sessions, limiter, handlers, log }: ConnectionDeps,
): void {
  const { input, rateLimit } = clientEvents[event];
  const handler = handlers[event] as Handler<E>;

  const listener = (payload: unknown, ack: unknown) => {
    if (typeof ack !== "function") return;
    const reply = ack as (response: Ack<unknown>) => void;

    const session = sessions.get(socket.data.playerId);
    if (!session) {
      reply(ackError("UNAUTHENTICATED"));
      socket.disconnect(true);
      return;
    }
    if (!limiter.take(session.playerId, rateLimit)) {
      reply(ackError("RATE_LIMITED"));
      return;
    }
    const parsed = input.safeParse(payload);
    if (!parsed.success) {
      reply(ackError("BAD_REQUEST", parsed.error.issues[0]?.message));
      return;
    }

    try {
      reply(ackOk(handler({ session, socket }, parsed.data as ClientEventInput<E>)));
    } catch (error) {
      if (error instanceof AppError) {
        reply(ackError(error.code, error.message));
        return;
      }
      log.error({ err: error, event, playerId: session.playerId }, "socket handler failed");
      reply(ackError("INTERNAL"));
    }
  };

  // Socket.IO's typed `on` cannot be satisfied for a generic event name.
  (socket as unknown as { on(e: string, l: typeof listener): void }).on(event, listener);
}
