import { type MatchView, TRICKS_PER_HAND } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { Copy, LogOut, MessageCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Navigate, useParams } from "react-router";
import { leave, sendRoomChat } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button, IconButton } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { StatusDot } from "../../ui/StatusDot";
import { ChatPanel } from "../chat/ChatPanel";
import { GameTable } from "../game/GameTable";
import { currentTrickNumber, tricksPlayed } from "../game/model";
import { JoinRequests } from "./JoinRequests";
import { WaitingRoom } from "./WaitingRoom";

/** Where the match is: hand, trick, and a dot per trick (won, in play, still to come). */
function MatchProgress({ match }: { match: MatchView }) {
  const done = tricksPlayed(match);
  const current = currentTrickNumber(match);
  const showTricks = match.phase === "playing" || match.phase === "trickComplete";
  return (
    <div className="order-last flex w-full items-center gap-5 pb-1 text-muted text-sm sm:order-none sm:w-auto sm:pb-0 sm:text-[15px]">
      <span>
        Hand <b className="text-fg">{match.handNumber}</b> of {match.handsPerMatch}
      </span>
      {match.phase === "bidding" ? (
        <span className="rounded-full bg-raised px-3 py-0.5 font-semibold text-fg">Bidding</span>
      ) : null}
      {showTricks ? (
        <span className="flex items-center gap-2.5">
          <span>
            Trick <b className="text-fg">{current}</b> of {TRICKS_PER_HAND}
          </span>
          <span
            className="hidden gap-1.5 sm:flex"
            role="img"
            aria-label={`${done} ${done === 1 ? "trick" : "tricks"} played`}
          >
            {Array.from({ length: TRICKS_PER_HAND }, (_, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: dots are positions, not items
                key={i}
                className={`size-3 rounded-full ${
                  i < done
                    ? "bg-accent"
                    : i === current - 1
                      ? "border-2 border-fg"
                      : "border-2 border-[#3a554b]"
                }`}
              />
            ))}
          </span>
        </span>
      ) : null}
    </div>
  );
}

function RoomChat({ onClose }: { onClose: () => void }) {
  const messages = useGame((s) => s.chat.room);
  const playerId = useGame((s) => s.session?.playerId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* A pointer shortcut; Escape and the Close button do the same. */}
      <div aria-hidden onClick={onClose} className="hidden flex-1 bg-black/50 sm:block" />
      <div className="animate-card-arrive flex w-full flex-col border-line bg-panel shadow-2xl sm:w-96 sm:border-l">
        <div className="flex justify-end border-line border-b p-1.5">
          <Button variant="ghost" onClick={onClose} autoFocus>
            <X className="size-4" aria-hidden /> Close chat
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <ChatPanel
            title="Room chat"
            messages={messages}
            onSend={sendRoomChat}
            emptyText="Only the players in this room can read this chat."
            playerId={playerId}
          />
        </div>
      </div>
    </div>
  );
}

/** Messages from others that arrived while the chat was closed. */
function useUnread(open: boolean): number {
  const messages = useGame((s) => s.chat.room);
  const playerId = useGame((s) => s.session?.playerId);
  const [seen, setSeen] = useState(messages.length);
  useEffect(() => {
    if (open || messages.length < seen) setSeen(messages.length);
  }, [open, messages.length, seen]);
  return messages.slice(seen).filter((m) => m.from.playerId !== playerId).length;
}

function RoomScreen({ room, playerId }: { room: RoomView; playerId: string }) {
  const connected = useGame((s) => s.connection === "connected");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const unread = useUnread(chatOpen);
  const [resultsDismissed, setResultsDismissed] = useState(false);
  const finished = room.match?.phase === "matchComplete";
  const midMatch = room.status === "playing";

  useEffect(() => {
    if (!finished) setResultsDismissed(false);
  }, [finished]);

  const copyCode = () => {
    navigator.clipboard
      ?.writeText(room.code)
      .then(() => toast.success("Room code copied."))
      .catch(() => toast.error("Couldn't copy. Select the code instead."));
  };

  const onLeave = async () => {
    setLeaving(true);
    try {
      await leave();
    } catch (error) {
      showError(error);
      setLeaving(false);
    }
  };

  const showTable = room.match !== null && !(finished && resultsDismissed);
  const chatLabel = unread > 0 ? `Chat, ${unread} unread` : "Chat";

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-x-4 border-line border-b bg-panel px-2 sm:px-5 sm:py-2.5">
        <div className="flex items-center gap-1.5 pl-1.5 sm:gap-2.5 sm:pl-0">
          <StatusDot online={connected} label={connected ? "Connected" : "Reconnecting"} />
          <button
            type="button"
            onClick={copyCode}
            className="flex min-h-11 items-center gap-2 rounded-md px-2 font-extrabold text-lg tracking-[2px] hover:bg-raised"
            aria-label={`Room code ${room.code}. Copy`}
          >
            {room.code} <Copy className="size-4 text-muted" aria-hidden />
          </button>
        </div>
        {showTable && room.match && !finished ? <MatchProgress match={room.match} /> : null}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label={chatLabel}
            className="relative flex min-h-11 items-center gap-2 rounded-[10px] px-3 font-semibold text-[15px] hover:bg-raised sm:border sm:border-line sm:bg-raised sm:px-3.5 sm:hover:border-pip"
          >
            <MessageCircle className="size-5 sm:size-[18px]" aria-hidden />
            <span className="hidden sm:inline">Chat</span>
            {unread > 0 ? (
              <span
                aria-hidden
                className="absolute top-1 right-0.5 min-w-4 rounded-full bg-accent px-1 text-center font-bold text-[10px] text-ink leading-4 sm:static sm:min-w-5 sm:px-1.5 sm:text-xs sm:leading-5"
              >
                {unread}
              </span>
            ) : null}
          </button>
          <IconButton label="Leave room" onClick={() => setConfirmLeave(true)}>
            <LogOut className="size-5" aria-hidden />
          </IconButton>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        {showTable && room.match ? (
          <GameTable
            room={room}
            match={room.match}
            onDismissResults={() => setResultsDismissed(true)}
          />
        ) : (
          <WaitingRoom room={room} playerId={playerId} />
        )}
      </main>

      {chatOpen ? <RoomChat onClose={() => setChatOpen(false)} /> : null}

      {/* In the waiting room, requests sit in the open seats instead. */}
      {room.youAreHost && showTable ? <JoinRequests /> : null}

      <Modal open={confirmLeave} title="Leave this room?" onClose={() => setConfirmLeave(false)}>
        <p className="mb-6 text-soft text-sm">
          {midMatch
            ? "The match will end for everyone, and you'll lose your seat."
            : "You'll lose your seat. You can ask to join again later."}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmLeave(false)}>
            Stay
          </Button>
          <Button variant="danger" busy={leaving} onClick={onLeave}>
            Leave room
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export function RoomPage() {
  const { code = "" } = useParams();
  const session = useGame((s) => s.session);
  const connection = useGame((s) => s.connection);
  const room = useGame((s) => s.room);

  if (!session) {
    return connection === "idle" ? (
      <Navigate to="/play" replace />
    ) : (
      <p className="grid h-dvh place-items-center text-muted">Connecting…</p>
    );
  }
  if (room && room.code === code) return <RoomScreen room={room} playerId={session.playerId} />;
  if (session.roomCode === code) {
    return <p className="grid h-dvh place-items-center text-muted">Joining room {code}…</p>;
  }
  return <Navigate to={room ? `/room/${room.code}` : "/play"} replace />;
}
