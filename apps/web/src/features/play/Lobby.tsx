import { RoomCodeSchema, type RoomSummary } from "@card-32/protocol";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { secondsUntil, useNow } from "../../lib/time";
import { cancelJoin, createRoom, requestJoin, sendGlobalChat } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/TextField";
import { ChatPanel } from "../chat/ChatPanel";

const JoinSchema = z.object({ code: RoomCodeSchema });

function JoinByCode({ disabled }: { disabled: boolean }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{ code: string }>({ resolver: zodResolver(JoinSchema) });

  const onSubmit = async ({ code }: { code: string }) => {
    try {
      await requestJoin(code);
      reset();
    } catch (error) {
      showError(error);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex items-end gap-2">
      <TextField
        label="Join with a code"
        placeholder="ABC234"
        autoComplete="off"
        className="uppercase tracking-widest"
        error={errors.code?.message}
        {...register("code")}
      />
      <Button type="submit" busy={isSubmitting} disabled={disabled}>
        Ask to join
      </Button>
    </form>
  );
}

function PendingJoin() {
  const pending = useGame((s) => s.outgoingJoin);
  const now = useNow();
  if (!pending) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/50 bg-primary/10 px-4 py-3"
    >
      <p className="text-sm">
        Waiting for the host of <span className="font-bold tracking-wider">{pending.code}</span> to
        let you in.{" "}
        <span className="tabular text-zinc-400">{secondsUntil(pending.expiresAt, now)}s</span>
      </p>
      <Button variant="ghost" onClick={() => cancelJoin().catch(showError)}>
        Cancel request
      </Button>
    </div>
  );
}

function RoomRow({ room, busy }: { room: RoomSummary; busy: boolean }) {
  const full = room.playerCount >= 4;
  const reason = room.status === "playing" ? "Playing" : full ? "Full" : null;
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg bg-zinc-800 px-5 py-4">
      <div>
        <p className="font-bold text-lg tracking-wider">{room.code}</p>
        <p className="text-xs text-zinc-400">
          Hosted by {room.hostNickname}. {room.playerCount} of 4 seats taken.
        </p>
      </div>
      {reason ? (
        <span className="text-sm text-zinc-400">{reason}</span>
      ) : (
        <Button disabled={busy} onClick={() => requestJoin(room.code).catch(showError)}>
          {room.autoAccept ? "Join" : "Ask to join"}
        </Button>
      )}
    </li>
  );
}

export function Lobby() {
  const rooms = useGame((s) => s.rooms);
  const pending = useGame((s) => s.outgoingJoin);
  const globalChat = useGame((s) => s.chat.global);
  const playerId = useGame((s) => s.session?.playerId);
  const [creating, setCreating] = useState(false);

  const onCreate = async () => {
    setCreating(true);
    try {
      await createRoom();
    } catch (error) {
      showError(error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-8 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-zinc-800 border-b-2 pb-5">
          <JoinByCode disabled={pending !== null} />
          <Button variant="primary" busy={creating} disabled={pending !== null} onClick={onCreate}>
            Create a room
          </Button>
        </div>
        <PendingJoin />
        <section aria-labelledby="rooms-heading">
          <h2 id="rooms-heading" className="mb-3 font-bold text-xl">
            Open rooms
          </h2>
          {rooms.length === 0 ? (
            <p className="text-sm text-zinc-400">
              No rooms are open right now. Create one and share its code with your friends.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {rooms.map((room) => (
                <RoomRow key={room.code} room={room} busy={pending !== null} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="h-[28rem] overflow-hidden rounded-lg lg:h-[calc(100vh-9rem)]">
        <ChatPanel
          title="Everyone"
          messages={globalChat}
          onSend={sendGlobalChat}
          emptyText="Say hello to everyone in the lobby."
          playerId={playerId}
        />
      </div>
    </div>
  );
}
