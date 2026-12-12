import type {
  ClientEventInput,
  ClientEventName,
  ClientEventResults,
  RoomSummary,
} from "@card-32/protocol";
import { type ChatLog, createChatMessage } from "../chat";
import type { Clock } from "../clock";
import { AppError } from "../errors";
import type { Notifier } from "../notifier";
import type { RoomService } from "../rooms/roomService";
import type { Session, SessionStore } from "../sessions";
import { type AppSocket, LOBBY_CHANNEL } from "./types";

export interface HandlerContext {
  /** The caller's session, resolved from the socket's auth token. */
  readonly session: Session;
  readonly socket: AppSocket;
}

export type Handler<E extends ClientEventName> = (
  ctx: HandlerContext,
  input: ClientEventInput<E>,
) => ClientEventResults[E];

/** One handler per client event; the mapped type makes a missing handler a compile error. */
export type Handlers = { [E in ClientEventName]: Handler<E> };

export interface HandlerDeps {
  readonly sessions: SessionStore;
  readonly rooms: RoomService;
  readonly globalChat: ChatLog;
  readonly notifier: Notifier;
  readonly clock: Clock;
}

export function createHandlers({
  sessions,
  rooms,
  globalChat,
  notifier,
  clock,
}: HandlerDeps): Handlers {
  return {
    "session:rename": ({ session }, { nickname }) => {
      if (session.roomCode !== null) throw new AppError("ALREADY_IN_ROOM");
      if (session.pendingJoin !== null) throw new AppError("REQUEST_PENDING");
      session.nickname = nickname;
      return { nickname };
    },

    // The client disconnects once acknowledged; the socket's later events find no session.
    "session:end": ({ session }) => {
      if (session.roomCode !== null) {
        throw new AppError("ALREADY_IN_ROOM", "Leave the room before signing out.");
      }
      if (session.pendingJoin !== null) rooms.cancelJoin(session, session.pendingJoin.requestId);
      sessions.delete(session.playerId);
      return null;
    },

    "lobby:subscribe": ({ socket }): RoomSummary[] => {
      void socket.join(LOBBY_CHANNEL);
      socket.emit("chat:history", { scope: "global", messages: globalChat.list() });
      return rooms.summaries();
    },

    "chat:global": ({ session }, { text }) => {
      const message = createChatMessage(clock, "global", session, text);
      globalChat.push(message);
      notifier.toLobby("chat:message", message);
      return null;
    },

    "room:create": ({ session }, { settings }) => rooms.create(session, settings),
    "room:requestJoin": ({ session }, { code }) => rooms.requestJoin(session, code),
    "room:cancelJoin": ({ session }, { requestId }) => rooms.cancelJoin(session, requestId),
    "room:respondJoin": ({ session }, { requestId, accept }) =>
      rooms.respondJoin(session, requestId, accept),
    "room:updateSettings": ({ session }, { patch }) => rooms.updateSettings(session, patch),
    "room:kick": ({ session }, { playerId }) => rooms.kick(session, playerId),
    "room:leave": ({ session }) => rooms.leave(session),
    "chat:room": ({ session }, { text }) => rooms.chat(session, text),

    "match:start": ({ session }) => rooms.startMatch(session),
    "game:bid": ({ session }, { value }) => rooms.act(session, { type: "bid", value }),
    "game:play": ({ session }, { card }) => rooms.act(session, { type: "play", card }),
  };
}
