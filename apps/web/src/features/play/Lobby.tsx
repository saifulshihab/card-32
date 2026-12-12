import { RoomCodeSchema, type RoomSummary } from "@card-32/protocol";
import { zodResolver } from "@hookform/resolvers/zod";
import { Hourglass, KeyRound, Plus } from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { secondsUntil, useNow } from "../../lib/time";
import { cancelJoin, createRoom, requestJoin, sendGlobalChat } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";
import { CardBack } from "../../ui/PlayingCard";
import { ChatPanel } from "../chat/ChatPanel";

const JoinSchema = z.object({ code: RoomCodeSchema });

const card = "flex flex-col rounded-2xl border border-line bg-panel p-5";

/** Start a room: the main way in, so it gets the felt and the mint button. */
function StartRoom({ disabled }: { disabled: boolean }) {
  const [creating, setCreating] = useState(false);
  const onCreate = async () => {
    setCreating(true);
    try {
      await createRoom();
    } catch (error) {
      showError(error);
      setCreating(false);
    }
  };
  return (
    <section
      aria-labelledby="start-title"
      className="felt relative flex flex-col gap-4 overflow-hidden rounded-2xl p-6 shadow-[inset_0_0_0_6px_var(--color-felt-edge),inset_0_0_50px_rgb(0_0_0/0.45)]"
    >
      <div aria-hidden className="absolute right-6 -bottom-7 flex rotate-6 opacity-70">
        <CardBack size="md" className="-rotate-12" />
        <CardBack size="md" className="-ml-8 rotate-3" />
        <CardBack size="md" className="-ml-8 rotate-16" />
      </div>
      <div className="flex max-w-[28ch] flex-col gap-1.5">
        <h2 id="start-title" className="font-extrabold text-2xl tracking-tight">
          Start a room
        </h2>
        <p className="text-[15px] text-soft">
          You host. Send the invite link to three friends and start when everyone is seated.
        </p>
      </div>
      <Button
        variant="primary"
        size="lg"
        className="self-start"
        busy={creating}
        disabled={disabled}
        onClick={onCreate}
      >
        <Plus className="size-5" aria-hidden /> Create a room
      </Button>
    </section>
  );
}

/** Join with a code a friend sent. The error sits under the row, so the button stays in line. */
function JoinByCode({ disabled }: { disabled: boolean }) {
  const id = useId();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{ code: string }>({ resolver: zodResolver(JoinSchema) });
  const error = errors.code?.message;

  const onSubmit = async ({ code }: { code: string }) => {
    try {
      await requestJoin(code);
      reset();
    } catch (failure) {
      showError(failure);
    }
  };

  return (
    <section aria-labelledby={`${id}-title`} className={`${card} gap-4`}>
      <div className="flex flex-col gap-1.5">
        <h2
          id={`${id}-title`}
          className="flex items-center gap-2 font-extrabold text-2xl tracking-tight"
        >
          <KeyRound className="size-5 text-accent" aria-hidden /> Have a code?
        </h2>
        <p className="text-[15px] text-muted">
          The host lets you in, or you're seated straight away.
        </p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-1.5">
        <label htmlFor={id} className="font-semibold text-sm text-soft">
          Join with a code
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            placeholder="ABC234"
            autoComplete="off"
            spellCheck={false}
            maxLength={6}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={`min-h-[50px] w-0 min-w-0 flex-1 rounded-xl border bg-ground px-4 font-extrabold text-xl uppercase tracking-[0.3em] outline-none transition placeholder:font-semibold placeholder:text-pip placeholder:tracking-[0.3em] ${
              error ? "border-coral" : "border-line focus:border-accent"
            }`}
            {...register("code")}
          />
          <Button type="submit" size="lg" busy={isSubmitting} disabled={disabled}>
            Ask to join
          </Button>
        </div>
        <p
          id={`${id}-error`}
          className={`min-h-4 text-xs ${error ? "font-semibold text-coral" : "text-muted"}`}
        >
          {error ?? "6 letters and numbers, like ABC234."}
        </p>
      </form>
    </section>
  );
}

function PendingJoin() {
  const pending = useGame((s) => s.outgoingJoin);
  const now = useNow();
  if (!pending) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/60 bg-gold/10 px-5 py-3.5"
    >
      <p className="flex items-center gap-2.5 text-[15px]">
        <Hourglass className="size-4 shrink-0 text-gold" aria-hidden />
        <span>
          Waiting for the host of <b className="tracking-wider">{pending.code}</b> to let you in.{" "}
          <span className="text-muted tabular">{secondsUntil(pending.expiresAt, now)}s</span>
        </span>
      </p>
      <Button variant="ghost" onClick={() => cancelJoin().catch(showError)}>
        Cancel request
      </Button>
    </div>
  );
}

/** Four little seats, filled for each player at the table. */
function SeatDots({ taken }: { taken: number }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={`size-2.5 rounded-full ${i < taken ? "bg-accent" : "border-2 border-pip"}`}
        />
      ))}
    </span>
  );
}

function RoomCard({ room, busy }: { room: RoomSummary; busy: boolean }) {
  const full = room.playerCount >= 4;
  const reason = room.status === "playing" ? "Playing" : full ? "Full" : null;
  return (
    <li
      className={`flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4.5 transition ${reason ? "opacity-70" : "hover:border-pip"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-extrabold text-xl tracking-[0.15em]">{room.code}</p>
          <p className="truncate text-muted text-sm">Hosted by {room.hostNickname}</p>
        </div>
        {reason ? (
          <span className="shrink-0 rounded-full bg-raised px-2.5 py-0.5 font-semibold text-muted text-xs">
            {reason}
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm text-soft">
          <SeatDots taken={room.playerCount} />
          {room.playerCount} of 4 seated
        </span>
        {reason ? null : (
          <Button disabled={busy} onClick={() => requestJoin(room.code).catch(showError)}>
            {room.autoAccept ? "Join" : "Ask to join"}
          </Button>
        )}
      </div>
    </li>
  );
}

/** No rooms listed: say what that means and where to go instead. */
function EmptyRooms() {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border-2 border-line border-dashed px-6 py-12 text-center">
      <div aria-hidden className="flex">
        <CardBack size="md" className="-rotate-12 opacity-60" />
        <CardBack size="md" className="-ml-6 opacity-80" />
        <CardBack size="md" className="-ml-6 rotate-12 opacity-60" />
      </div>
      <div className="flex max-w-[42ch] flex-col gap-1.5">
        <p className="font-extrabold text-xl">No open rooms right now</p>
        <p className="text-[15px] text-muted">
          Rooms show up here when a host lists them. Most games start with a link between friends:
          start a room above and send yours.
        </p>
      </div>
    </div>
  );
}

function OpenRooms({ busy }: { busy: boolean }) {
  const rooms = useGame((s) => s.rooms);
  // Rooms you can join first; then by how close they are to starting.
  const sorted = [...rooms].sort((a, b) => {
    const blocked = (r: RoomSummary) => (r.status === "playing" || r.playerCount >= 4 ? 1 : 0);
    return blocked(a) - blocked(b) || b.playerCount - a.playerCount;
  });
  return (
    <section aria-labelledby="rooms-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="rooms-heading" className="flex items-center gap-2.5 font-extrabold text-xl">
          Open rooms
          {rooms.length > 0 ? (
            <span className="rounded-full bg-raised px-2 py-0.5 font-semibold text-muted text-sm tabular">
              {rooms.length}
            </span>
          ) : null}
        </h2>
        <span className="flex items-center gap-2 text-muted text-xs">
          <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-accent" />
          Updates live
        </span>
      </div>
      {rooms.length === 0 ? (
        <EmptyRooms />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {sorted.map((room) => (
            <RoomCard key={room.code} room={room} busy={busy} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Lobby() {
  const nickname = useGame((s) => s.session?.nickname);
  const pending = useGame((s) => s.outgoingJoin !== null);
  const globalChat = useGame((s) => s.chat.global);
  const playerId = useGame((s) => s.session?.playerId);

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <h1 className="font-extrabold text-3xl tracking-tight sm:text-4xl">
            Find a table{nickname ? `, ${nickname}` : ""}
          </h1>
          <p className="mt-1.5 text-[17px] text-muted">
            Start a room and invite three friends, or join one that's open.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <StartRoom disabled={pending} />
          <JoinByCode disabled={pending} />
        </div>
        <PendingJoin />
        <OpenRooms busy={pending} />
      </div>
      <div className="h-[28rem] overflow-hidden rounded-2xl border border-line lg:sticky lg:top-6 lg:h-[calc(100dvh-8rem)]">
        <ChatPanel
          title="Everyone"
          messages={globalChat}
          onSend={sendGlobalChat}
          emptyText="Nobody has said anything yet. Say hello to everyone in the lobby."
          playerId={playerId}
        />
      </div>
    </div>
  );
}
