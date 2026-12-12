// Everything the player can do. Components call these; they never touch the socket.
import type { RoomSettingsPatch } from "@card-32/protocol";
import { leaveRoom, signedOut, useGame } from "../store/gameStore";
import { connect, disconnect, RequestError, request } from "./client";
import { clearToken, createSession, loadToken, saveToken } from "./sessionApi";

/** Reconnects with a token saved in this tab, if there is one. */
export function resumeSession(): void {
  const token = loadToken();
  if (token) connect(token);
}

export async function startSession(nickname: string): Promise<void> {
  const { token } = await createSession(nickname);
  saveToken(token);
  connect(token);
}

/** Changes your nickname. Only outside a room, with no join request waiting. */
export async function rename(nickname: string): Promise<void> {
  const result = await request("session:rename", { nickname });
  const session = useGame.getState().session;
  if (session) useGame.setState({ session: { ...session, nickname: result.nickname } });
}

/**
 * Signs out: the server ends the session (withdrawing any join request) and this tab forgets
 * it. If the server can't be reached, the tab still signs out; the session expires on its own.
 */
export async function signOut(): Promise<void> {
  try {
    await request("session:end", {});
  } catch (error) {
    const unreachable =
      error instanceof RequestError && (error.code === "OFFLINE" || error.code === "TIMEOUT");
    if (!unreachable) throw error;
  }
  disconnect();
  clearToken();
  useGame.setState(signedOut());
}

export async function subscribeLobby(): Promise<void> {
  useGame.setState({ rooms: await request("lobby:subscribe", {}) });
}

export const sendGlobalChat = (text: string) => request("chat:global", { text });
export const sendRoomChat = (text: string) => request("chat:room", { text });

export async function createRoom(settings?: RoomSettingsPatch): Promise<string> {
  const { code } = await request("room:create", settings ? { settings } : {});
  return code;
}

/** Returns the room code if seated immediately, or null if waiting for the host. */
export async function requestJoin(code: string): Promise<string | null> {
  const outcome = await request("room:requestJoin", { code });
  if (outcome.status === "joined") return outcome.code;
  useGame.setState({
    outgoingJoin: {
      code: code.trim().toUpperCase(),
      requestId: outcome.requestId,
      expiresAt: outcome.expiresAt,
    },
  });
  return null;
}

export async function cancelJoin(): Promise<void> {
  const pending = useGame.getState().outgoingJoin;
  if (!pending) return;
  await request("room:cancelJoin", { requestId: pending.requestId });
  useGame.setState({ outgoingJoin: null });
}

export const respondJoin = (requestId: string, accept: boolean) =>
  request("room:respondJoin", { requestId, accept });

export const updateSettings = (patch: RoomSettingsPatch) =>
  request("room:updateSettings", { patch });

export const kick = (playerId: string) => request("room:kick", { playerId });

export async function leave(): Promise<void> {
  await request("room:leave", {});
  useGame.setState(leaveRoom(useGame.getState()));
}

export const startMatch = () => request("match:start", {});
export const bid = (value: number) => request("game:bid", { value });
export const play = (card: number) => request("game:play", { card });
