// Builds the server without starting it, so tests can run it in-process on any port.
import { randomInt } from "node:crypto";
import type { Rng } from "@card-32/engine";
import { MAX_PAYLOAD_BYTES } from "@card-32/protocol";
import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { Server } from "socket.io";
import { ChatLog } from "./chat";
import { type Clock, systemClock } from "./clock";
import type { Config } from "./config";
import { registerHttpRoutes } from "./http";
import { LobbyFeed } from "./lobby";
import { RoomService } from "./rooms/roomService";
import { SessionStore } from "./sessions";
import { attachSocketHandlers } from "./socket/connection";
import { createHandlers } from "./socket/handlers";
import { RateLimiter } from "./socket/rateLimiter";
import { createSocketNotifier } from "./socket/socketNotifier";
import type { AppServer } from "./socket/types";

export interface AppOptions {
  readonly config: Config;
  /** Defaults to `crypto.randomInt`. Tests pass a seeded generator. */
  readonly rng?: Rng;
  /** Defaults to the system clock. Tests pass a manual clock. */
  readonly clock?: Clock;
}

export interface App {
  readonly fastify: FastifyInstance;
  readonly io: AppServer;
  readonly rooms: RoomService;
  readonly sessions: SessionStore;
  /** Starts listening and returns the base URL. */
  listen(): Promise<string>;
  /** Tells clients, disconnects them, cancels timers and closes the server. */
  close(): Promise<void>;
}

const cryptoRng: Rng = (maxExclusive) => randomInt(maxExclusive);

export async function createApp({
  config,
  rng = cryptoRng,
  clock = systemClock,
}: AppOptions): Promise<App> {
  const fastify = Fastify({
    logger: { level: config.logLevel },
    trustProxy: config.trustProxy,
    bodyLimit: MAX_PAYLOAD_BYTES,
  });
  const origins = [...config.allowedOrigins];
  await fastify.register(cors, { origin: origins });

  const io: AppServer = new Server(fastify.server, {
    cors: { origin: origins },
    maxHttpBufferSize: MAX_PAYLOAD_BYTES,
    serveClient: false,
  });

  const log = fastify.log;
  const notifier = createSocketNotifier(io);
  const limiter = new RateLimiter(clock);
  const sessions = new SessionStore(clock, (session) => limiter.forget(session.playerId));
  let lobby: LobbyFeed | null = null;
  const rooms = new RoomService({
    clock,
    rng,
    sessions,
    notifier,
    log,
    onListChanged: () => lobby?.changed(),
  });
  lobby = new LobbyFeed(clock, notifier, () => rooms.summaries());
  const globalChat = new ChatLog();

  await registerHttpRoutes(fastify, { sessions, sessionsPerMinute: config.sessionsPerMinute });
  attachSocketHandlers(io, {
    sessions,
    rooms,
    limiter,
    clock,
    log,
    handlers: createHandlers({ sessions, rooms, globalChat, notifier, clock }),
  });
  sessions.startSweeping();

  fastify.addHook("preClose", async () => {
    io.emit("server:shutdown");
    rooms.shutdown();
    lobby?.stop();
    sessions.stop();
    io.disconnectSockets(true);
    // Fastify closes the HTTP server itself; only close Socket.IO's engine here.
    io.engine.close();
  });

  return {
    fastify,
    io,
    rooms,
    sessions,
    listen: () => fastify.listen({ port: config.port, host: config.host }),
    close: () => fastify.close(),
  };
}
