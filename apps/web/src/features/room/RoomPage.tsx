import type { RoomView } from "@card-32/protocol";
import { Copy, LogOut, MessageSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Navigate, useParams } from "react-router";
import { leave, sendRoomChat } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { StatusDot } from "../../ui/StatusDot";
import { ChatPanel } from "../chat/ChatPanel";
import { GameTable } from "../game/GameTable";
import { JoinRequests } from "./JoinRequests";
import { WaitingRoom } from "./WaitingRoom";

function RoomChat() {
  const messages = useGame((s) => s.chat.room);
  const playerId = useGame((s) => s.session?.playerId);
  return (
    <ChatPanel
      title="Room chat"
      messages={messages}
      onSend={sendRoomChat}
      emptyText="Only the players in this room can read this chat."
      playerId={playerId}
    />
  );
}

function RoomScreen({ room, playerId }: { room: RoomView; playerId: string }) {
  const connected = useGame((s) => s.connection === "connected");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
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

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 bg-zinc-800 px-4 py-2 shadow">
        <div className="flex items-center gap-3">
          <StatusDot online={connected} label={connected ? "Connected" : "Reconnecting"} />
          <button
            type="button"
            onClick={copyCode}
            className="flex items-center gap-2 rounded px-2 py-1 font-bold tracking-wider hover:bg-zinc-700"
            aria-label={`Room code ${room.code}. Copy`}
          >
            {room.code} <Copy className="size-3.5 text-zinc-400" aria-hidden />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" className="xl:hidden" onClick={() => setChatOpen(true)}>
            <MessageSquare className="size-4" aria-hidden /> Chat
          </Button>
          <Button variant="ghost" onClick={() => setConfirmLeave(true)}>
            <LogOut className="size-4" aria-hidden /> Leave room
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto">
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
        <aside className="hidden w-80 border-zinc-900 border-l-4 xl:block">
          <RoomChat />
        </aside>
      </div>

      {chatOpen ? (
        <div className="fixed inset-0 z-40 flex flex-col bg-zinc-900 xl:hidden">
          <div className="flex justify-end bg-zinc-800 p-2">
            <Button variant="ghost" onClick={() => setChatOpen(false)}>
              <X className="size-4" aria-hidden /> Close chat
            </Button>
          </div>
          <div className="min-h-0 flex-1">
            <RoomChat />
          </div>
        </div>
      ) : null}

      {room.youAreHost ? <JoinRequests /> : null}

      <Modal open={confirmLeave} title="Leave this room?" onClose={() => setConfirmLeave(false)}>
        <p className="mb-6 text-sm text-zinc-300">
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
      <p className="grid h-dvh place-items-center text-zinc-400">Connecting…</p>
    );
  }
  if (room && room.code === code) return <RoomScreen room={room} playerId={session.playerId} />;
  if (session.roomCode === code) {
    return <p className="grid h-dvh place-items-center text-zinc-400">Joining room {code}…</p>;
  }
  return <Navigate to={room ? `/room/${room.code}` : "/play"} replace />;
}
