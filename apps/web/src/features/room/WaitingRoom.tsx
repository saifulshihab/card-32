import { SEATS, type Seat } from "@card-32/engine";
import {
  HANDS_PER_MATCH,
  type MemberView,
  type RoomSettings,
  type RoomView,
} from "@card-32/protocol";
import { Check, Crown, UserMinus, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import toast from "react-hot-toast";
import { type TablePosition, tablePosition } from "../../lib/seats";
import { kick, startMatch, updateSettings } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";
import { seatColour } from "../game/model";
import { JoinRequestCard } from "./JoinRequests";

/** The link a friend opens to ask for a seat. */
export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`;

function copy(text: string, what: string) {
  navigator.clipboard
    ?.writeText(text)
    .then(() => toast.success(`${what} copied.`))
    .catch(() => toast.error("Couldn't copy. Select the text instead."));
}

const panel = "flex flex-col rounded-2xl border border-line bg-panel p-4.5 sm:px-5";

/** Each seat's place around the table, seen from your chair (from `sm`). */
const seatPlace: Record<TablePosition, string> = {
  top: "sm:col-start-2 sm:row-start-1",
  left: "sm:col-start-1 sm:row-start-2",
  right: "sm:col-start-3 sm:row-start-2",
  bottom: "sm:col-start-2 sm:row-start-3",
};

function SeatCard({
  member,
  room,
  playerId,
  position,
}: {
  member: MemberView;
  room: RoomView;
  playerId: string;
  position: TablePosition;
}) {
  const isHost = member.playerId === room.hostId;
  const isYou = member.playerId === playerId;
  return (
    <div
      className={`relative flex w-full items-center gap-2.5 rounded-[14px] bg-ground/90 px-3.5 py-3 sm:w-48 ${
        isYou ? "border-2 border-accent" : "border border-line"
      }`}
    >
      <span
        aria-hidden
        className={`grid size-8 shrink-0 place-items-center rounded-full font-extrabold text-ink ${seatColour[position]}`}
      >
        {member.nickname.charAt(0).toUpperCase()}
      </span>
      <div className="flex min-w-0 flex-col">
        <b className="truncate">{isYou ? `${member.nickname} (you)` : member.nickname}</b>
        <span className="flex items-center gap-1.5 text-muted text-xs">
          {isHost ? (
            <>
              <Crown className="size-3.5 text-gold" aria-hidden /> Host
            </>
          ) : member.connected ? (
            <>
              <span aria-hidden className="size-[7px] rounded-full bg-accent" /> Connected
            </>
          ) : (
            <>
              <span aria-hidden className="size-[7px] rounded-full bg-coral" /> Reconnecting…
            </>
          )}
        </span>
      </div>
      {room.youAreHost && !isHost ? (
        <button
          type="button"
          onClick={() => kick(member.playerId).catch(showError)}
          aria-label={`Remove ${member.nickname}`}
          title={`Remove ${member.nickname}`}
          className="ml-auto grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-coral"
        >
          <UserMinus className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function OpenSeat({ code }: { code: string }) {
  return (
    <div className="flex min-h-16 w-full flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-fg/40 border-dashed px-3.5 py-3 sm:w-48">
      <span className="text-soft text-sm">Open seat</span>
      <button
        type="button"
        onClick={() => copy(inviteLink(code), "Invite link")}
        className="min-h-9 rounded-lg border border-accent px-3.5 font-bold text-[13px] text-accent hover:bg-accent/10"
      >
        Copy invite link
      </button>
    </div>
  );
}

function Seats({ room, playerId }: { room: RoomView; playerId: string }) {
  const allRequests = useGame((s) => s.joinRequests);
  const requests = room.youAreHost ? allRequests : [];
  const mySeat = room.members.find((m) => m.playerId === playerId)?.seat ?? 0;
  const open = SEATS.filter((seat) => !room.members.some((m) => m.seat === seat));
  // Each request waits in the open seat it would take; any extra wait below the table.
  const requestFor = new Map(open.map((seat, i) => [seat, requests[i]] as const));
  const overflow = requests.slice(open.length);

  return (
    <>
      <div className="felt relative rounded-[32px] p-4 sm:p-7">
        <p className="mb-3 text-center text-soft text-sm sm:absolute sm:top-1/2 sm:left-1/2 sm:mb-0 sm:-translate-1/2">
          {room.members.length} of 4 seated
        </p>
        <ul
          aria-label="Seats"
          className="grid grid-cols-1 justify-items-center gap-3.5 min-[480px]:grid-cols-2 sm:grid-cols-3 sm:grid-rows-3 sm:items-center"
        >
          {SEATS.map((seat: Seat) => {
            const position = tablePosition(seat, mySeat);
            const member = room.members.find((m) => m.seat === seat);
            const request = requestFor.get(seat);
            return (
              <li key={seat} className={`flex w-full justify-center ${seatPlace[position]}`}>
                {member ? (
                  <SeatCard member={member} room={room} playerId={playerId} position={position} />
                ) : request ? (
                  <JoinRequestCard request={request} className="w-full sm:w-52" />
                ) : (
                  <OpenSeat code={room.code} />
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {overflow.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          {overflow.map((request) => (
            <JoinRequestCard key={request.requestId} request={request} className="w-64" />
          ))}
        </div>
      ) : null}
    </>
  );
}

function Invite({ code }: { code: string }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} className={`${panel} gap-3`}>
      <h2 id={`${id}-title`} className="font-extrabold text-[17px]">
        Invite players
      </h2>
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="flex min-w-0 flex-[1_1_17rem] flex-col gap-1 text-[13px] text-muted">
          Invite link
          <input
            readOnly
            value={inviteLink(code)}
            onFocus={(event) => event.currentTarget.select()}
            className="min-h-11 rounded-[10px] border border-line bg-ground px-3 text-base text-fg outline-none focus:border-accent"
          />
        </label>
        <Button variant="primary" onClick={() => copy(inviteLink(code), "Invite link")}>
          Copy link
        </Button>
        <Button onClick={() => copy(code, "Room code")}>Copy code</Button>
      </div>
    </section>
  );
}

/** How long a finished trick stays up. The room may hold another allowed value too. */
const DELAY_CHOICES = [1000, 2000, 3000, 5000];

function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`relative flex items-start justify-between gap-3.5 ${disabled ? "" : "cursor-pointer"}`}
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-[15px]">{label}</span>
        <span className="text-[13px] text-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={`relative h-[26px] w-11 shrink-0 rounded-full transition peer-focus-visible:outline-2 peer-focus-visible:outline-accent peer-focus-visible:outline-offset-2 ${
          checked ? "bg-primary" : "bg-[#3a554b]"
        } ${disabled ? "opacity-60" : ""}`}
      >
        <span
          className={`absolute top-[3px] size-5 rounded-full bg-fg transition-[left] ${
            checked ? "left-[21px]" : "left-[3px]"
          }`}
        />
      </span>
    </label>
  );
}

function Settings({ room }: { room: RoomView }) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const { settings } = room;
  const locked = !room.youAreHost || saving;
  const delays = [...new Set([...DELAY_CHOICES, settings.revealDelayMs])].sort((a, b) => a - b);

  const save = async (patch: Partial<RoomSettings>) => {
    setSaving(true);
    try {
      await updateSettings(patch);
    } catch (error) {
      showError(error);
    } finally {
      setSaving(false);
    }
  };

  const stepper =
    "grid size-11 place-items-center rounded-[10px] border border-line bg-raised text-xl hover:border-pip disabled:opacity-40 disabled:hover:border-line";

  return (
    <section aria-labelledby={`${id}-title`} className={`${panel} gap-4.5`}>
      <div>
        <h2 id={`${id}-title`} className="font-extrabold text-[17px]">
          Match settings
        </h2>
        {room.youAreHost ? null : (
          <p className="mt-0.5 text-[13px] text-muted">Only the host can change these.</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px]">Hands per match</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Fewer hands"
            disabled={locked || settings.handsPerMatch <= HANDS_PER_MATCH.min}
            onClick={() => save({ handsPerMatch: settings.handsPerMatch - 1 })}
            className={stepper}
          >
            −
          </button>
          <output
            aria-live="polite"
            aria-label={`${settings.handsPerMatch} ${settings.handsPerMatch === 1 ? "hand" : "hands"} per match`}
            className="min-w-8 text-center font-extrabold text-[22px] tabular"
          >
            {settings.handsPerMatch}
          </output>
          <button
            type="button"
            aria-label="More hands"
            disabled={locked || settings.handsPerMatch >= HANDS_PER_MATCH.max}
            onClick={() => save({ handsPerMatch: settings.handsPerMatch + 1 })}
            className={stepper}
          >
            +
          </button>
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px]">Show a finished trick for</legend>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${delays.length}, minmax(0, 1fr))` }}
        >
          {delays.map((ms) => {
            const selected = settings.revealDelayMs === ms;
            return (
              <label
                key={ms}
                className={`relative grid min-h-11 place-items-center rounded-[10px] border-2 font-bold text-[15px] transition has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                  selected ? "border-accent bg-accent/15" : "border-line bg-raised"
                } ${locked ? "" : "cursor-pointer hover:border-pip"} ${locked && !selected ? "opacity-60" : ""}`}
              >
                <input
                  type="radio"
                  name={`${id}-delay`}
                  checked={selected}
                  disabled={locked}
                  onChange={() => save({ revealDelayMs: ms })}
                  className="sr-only"
                />
                {ms / 1000}s
              </label>
            );
          })}
        </div>
      </fieldset>

      <Switch
        label="Let players in without asking"
        hint="Anyone with the link takes a free seat."
        checked={settings.autoAcceptJoinRequests}
        disabled={locked}
        onChange={(on) => save({ autoAcceptJoinRequests: on })}
      />
      <Switch
        label="Show in the open rooms list"
        hint="When off, only people with the link or code can find you."
        checked={settings.listed}
        disabled={locked}
        onChange={(on) => save({ listed: on })}
      />
    </section>
  );
}

function CheckItem({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <Check className="size-4 text-accent" aria-label="Done" />
      ) : (
        <X className="size-4 text-coral" aria-label="Not yet" />
      )}
      {children}
    </li>
  );
}

function Ready({ room }: { room: RoomView }) {
  const id = useId();
  const [starting, setStarting] = useState(false);
  const seated = room.members.length;
  const connected = room.members.every((m) => m.connected);
  const ready = seated === 4 && connected;
  const host = room.members.find((m) => m.playerId === room.hostId);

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
    <section aria-labelledby={`${id}-title`} className={`${panel} gap-3`}>
      <h2 id={`${id}-title`} className="font-extrabold text-[17px]">
        Ready to start?
      </h2>
      <ul className="flex flex-col gap-2 text-[15px]">
        <CheckItem ok={seated === 4}>
          Four players seated <span className="text-muted">({seated} of 4)</span>
        </CheckItem>
        <CheckItem ok={connected}>Everyone connected</CheckItem>
      </ul>
      {room.youAreHost ? (
        <>
          <Button variant="primary" size="lg" busy={starting} disabled={!ready} onClick={onStart}>
            Start match
          </Button>
          {ready ? null : (
            <p className="text-[13px] text-muted">Starts when 4 connected players are seated.</p>
          )}
        </>
      ) : (
        <p className="text-[13px] text-muted">{host?.nickname ?? "The host"} starts the match.</p>
      )}
    </section>
  );
}

export function WaitingRoom({ room, playerId }: { room: RoomView; playerId: string }) {
  const host = room.members.find((m) => m.playerId === room.hostId);
  const ready = room.members.length === 4 && room.members.every((m) => m.connected);
  const missing = 4 - room.members.length;

  return (
    <div className="mx-auto flex w-full max-w-[70rem] flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="font-extrabold text-3xl tracking-tight sm:text-[40px]">
          Room <span className="tracking-[3px]">{room.code}</span>
        </h1>
        <p className="mt-1.5 text-[17px] text-muted">
          {missing > 0
            ? `${missing} more ${missing === 1 ? "player" : "players"} needed. Send your friends the link: opening it asks the host to let them in.`
            : ready
              ? room.youAreHost
                ? "Everyone is here. Start the match when you're ready."
                : `Everyone is here. Waiting for ${host?.nickname ?? "the host"} to start.`
              : "Waiting for everyone to reconnect."}
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_35rem] flex-col gap-5">
          {missing > 0 ? <Invite code={room.code} /> : null}
          <Seats room={room} playerId={playerId} />
        </div>
        <aside className="flex min-w-0 flex-[1_1_20rem] flex-col gap-5">
          <Settings room={room} />
          <Ready room={room} />
        </aside>
      </div>
    </div>
  );
}
