import { SEATS } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { Crown, Settings, UserMinus } from "lucide-react";
import { useState } from "react";
import { kick, startMatch } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { StatusDot } from "../../ui/StatusDot";
import { SettingsDialog } from "./SettingsDialog";

export function WaitingRoom({ room, playerId }: { room: RoomView; playerId: string }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const host = room.members.find((m) => m.playerId === room.hostId);
  const ready = room.members.length === 4 && room.members.every((m) => m.connected);
  const missing = 4 - room.members.length;

  const onStart = async () => {
    setStarting(true);
    try {
      await startMatch();
    } catch (error) {
      showError(error);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8">
      <div>
        <h1 className="font-extrabold text-3xl">
          Room <span className="tracking-wider">{room.code}</span>
        </h1>
        <p className="mt-2 text-zinc-300">
          {missing > 0
            ? `Share the code with your friends. ${missing} more ${missing === 1 ? "player" : "players"} needed.`
            : ready
              ? room.youAreHost
                ? "Everyone is here. Start the match when you're ready."
                : `Everyone is here. Waiting for ${host?.nickname ?? "the host"} to start.`
              : "Waiting for everyone to reconnect."}
        </p>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Seats">
        {SEATS.map((seat) => {
          const member = room.members.find((m) => m.seat === seat);
          if (!member) {
            return (
              <li
                key={seat}
                className="grid h-32 place-items-center rounded-xl border-2 border-zinc-700 border-dashed text-sm text-zinc-500"
              >
                Open seat
              </li>
            );
          }
          const isHost = member.playerId === room.hostId;
          return (
            <li
              key={seat}
              className="relative flex h-32 flex-col items-center justify-center gap-2 rounded-xl bg-zinc-800 p-3"
            >
              <StatusDot
                online={member.connected}
                label={member.connected ? "Connected" : "Reconnecting"}
              />
              <p className="max-w-full truncate font-semibold">
                {member.playerId === playerId ? `${member.nickname} (you)` : member.nickname}
              </p>
              {isHost ? (
                <p className="flex items-center gap-1 text-xs text-amber-300">
                  <Crown className="size-3.5" aria-hidden /> Host
                </p>
              ) : null}
              {room.youAreHost && !isHost ? (
                <button
                  type="button"
                  onClick={() => kick(member.playerId).catch(showError)}
                  aria-label={`Remove ${member.nickname}`}
                  className="absolute top-2 right-2 rounded p-1 text-zinc-500 hover:bg-zinc-700 hover:text-red-400"
                >
                  <UserMinus className="size-4" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-zinc-800 px-5 py-4 text-sm">
        <p className="text-zinc-300">
          {room.settings.handsPerMatch} {room.settings.handsPerMatch === 1 ? "hand" : "hands"} per
          match. Finished tricks stay up for {room.settings.revealDelayMs / 1000}s.{" "}
          {room.settings.autoAcceptJoinRequests
            ? "Players join without asking."
            : "Players ask to join."}
        </p>
        {room.youAreHost ? (
          <div className="flex gap-2">
            <Button onClick={() => setSettingsOpen(true)}>
              <Settings className="size-4" aria-hidden /> Settings
            </Button>
            <Button variant="primary" busy={starting} disabled={!ready} onClick={onStart}>
              Start match
            </Button>
          </div>
        ) : null}
      </div>

      {room.youAreHost ? (
        <SettingsDialog
          open={settingsOpen}
          settings={room.settings}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
