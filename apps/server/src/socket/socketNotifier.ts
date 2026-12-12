import type { Notifier } from "../notifier";
import { type AppServer, LOBBY_CHANNEL, playerChannel } from "./types";

type UntypedEmitter = { emit(event: string, ...args: unknown[]): boolean };

export function createSocketNotifier(io: AppServer): Notifier {
  // Socket.IO's typed emit can't accept a generic event name with spread arguments;
  // the Notifier interface keeps callers type-checked instead.
  const emitTo = (channel: string, event: string, args: unknown[]) =>
    (io.to(channel) as unknown as UntypedEmitter).emit(event, ...args);

  return {
    toPlayer: (playerId, event, ...args) => {
      emitTo(playerChannel(playerId), event, args);
    },
    toLobby: (event, ...args) => {
      emitTo(LOBBY_CHANNEL, event, args);
    },
  };
}
