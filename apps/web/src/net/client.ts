// The socket connection. Server events update the store; requests return a promise.
import type {
  Ack,
  ClientEventName,
  ClientEventPayload,
  ClientEventResults,
  ClientToServerEvents,
  ServerToClientEvents,
} from "@card-32/protocol";
// Constants come from zod-free entry points, so the schemas load only with the forms.
import { ERROR_MESSAGES, type ErrorCode } from "@card-32/protocol/errors";
import { TIMING } from "@card-32/protocol/limits";
import toast from "react-hot-toast";
import { io, type Socket } from "socket.io-client";
import { SERVER_URL } from "../config";
import {
  leaveRoom,
  receiveChat,
  receiveJoinRequest,
  receiveRoom,
  resolveJoinRequest,
  signedOut,
  useGame,
} from "../store/gameStore";
import { clearToken } from "./sessionApi";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export class RequestError extends Error {
  override name = "RequestError";
  constructor(
    readonly code: ErrorCode | "TIMEOUT" | "OFFLINE",
    message: string,
  ) {
    super(message);
  }
}

let socket: GameSocket | null = null;
const set = useGame.setState;
const get = useGame.getState;

export function connect(token: string): void {
  socket?.disconnect();
  set({ connection: "connecting", replaced: false });

  const next: GameSocket = io(SERVER_URL, { auth: { token } });
  socket = next;

  next.on("connect", () => set({ connection: "connected" }));
  next.on("disconnect", (reason) => {
    // "io server disconnect" means the server ended this socket on purpose (e.g. replaced).
    set({ connection: reason === "io server disconnect" ? "idle" : "reconnecting" });
  });
  next.on("connect_error", (error) => {
    if (error.message === "UNAUTHENTICATED") {
      next.disconnect();
      clearToken();
      set(signedOut());
      toast("Your session ended. Choose a nickname to play again.");
      return;
    }
    set({ connection: "reconnecting" });
  });

  next.on("session:ready", (session) => {
    set({ session, connection: "connected" });
    if (session.roomCode === null && get().room) set(leaveRoom(get()));
  });
  next.on("session:replaced", () => set({ replaced: true, connection: "idle" }));
  next.on("server:shutdown", () => {
    toast("The server is restarting. Rooms will be reset.", { icon: "⚠️" });
  });

  next.on("lobby:rooms", (rooms) => set({ rooms }));
  next.on("chat:history", ({ scope, messages }) =>
    set({ chat: { ...get().chat, [scope]: messages } }),
  );
  next.on("chat:message", (message) => set(receiveChat(get(), message)));

  next.on("room:state", (view) => set(receiveRoom(get(), view)));
  next.on("room:joinRequest", (request) => set(receiveJoinRequest(get(), request)));
  next.on("room:joinRequestResolved", ({ requestId }) => set(resolveJoinRequest(get(), requestId)));
  next.on("room:joinResult", ({ status }) => {
    set({ outgoingJoin: null });
    if (status === "rejected") toast.error("The host declined your request.");
    if (status === "expired") toast.error("The host didn't answer in time.");
  });
  next.on("room:removed", ({ reason }) => {
    set(leaveRoom(get()));
    if (reason === "kicked") toast.error("The host removed you from the room.");
    if (reason === "timeout") toast.error("You were away too long and lost your seat.");
  });
  next.on("room:notice", ({ kind, text }) => {
    if (kind === "success") toast.success(text);
    else toast(text, kind === "warning" ? { icon: "⚠️" } : {});
  });
}

/** Closes the connection on purpose (signing out), without a "reconnecting" state. */
export function disconnect(): void {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

/** Sends a client event. Resolves with the result, or throws a RequestError. */
export async function request<E extends ClientEventName>(
  event: E,
  payload: ClientEventPayload<E>,
): Promise<ClientEventResults[E]> {
  if (!socket?.connected) {
    throw new RequestError("OFFLINE", "You're offline. Waiting to reconnect…");
  }
  // Socket.IO's typed emitWithAck can't take a generic event name.
  const emit = socket.timeout(TIMING.ackTimeoutMs).emitWithAck as unknown as (
    event: string,
    payload: unknown,
  ) => Promise<Ack<ClientEventResults[E]>>;

  let ack: Ack<ClientEventResults[E]>;
  try {
    ack = await emit.call(socket.timeout(TIMING.ackTimeoutMs), event, payload);
  } catch {
    throw new RequestError("TIMEOUT", "The server didn't respond. Try again.");
  }
  if (!ack.ok) throw new RequestError(ack.error.code, ack.error.message);
  return ack.data;
}

/** Shows a request failure as a toast. Use as `.catch(showError)`. */
export function showError(error: unknown): void {
  toast.error(error instanceof Error ? error.message : ERROR_MESSAGES.INTERNAL);
}
