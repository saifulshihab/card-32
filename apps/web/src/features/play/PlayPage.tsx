import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { subscribeLobby } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { StatusDot } from "../../ui/StatusDot";
import { Lobby } from "./Lobby";
import { NicknameForm } from "./NicknameForm";

export function PlayPage() {
  const navigate = useNavigate();
  const session = useGame((s) => s.session);
  const connection = useGame((s) => s.connection);
  const roomCode = useGame((s) => s.room?.code ?? null);

  // You can only be in one room; if you are in one, that's where you belong.
  useEffect(() => {
    if (roomCode) navigate(`/room/${roomCode}`);
  }, [roomCode, navigate]);

  useEffect(() => {
    if (session && connection === "connected") subscribeLobby().catch(showError);
  }, [session, connection]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-zinc-800 shadow">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5 text-sm">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-lg">
            <img src="/images/card-32-logo.png" alt="" className="h-7" />
            Card 32
          </Link>
          {session ? (
            <p className="flex items-center gap-2">
              <StatusDot online={connection === "connected"} />
              Playing as <span className="font-semibold">{session.nickname}</span>
            </p>
          ) : null}
        </div>
      </header>
      {session ? (
        <Lobby />
      ) : connection === "connecting" ? (
        <p className="m-auto text-zinc-400">Connecting…</p>
      ) : (
        <div className="grid flex-1 place-items-center px-4">
          <NicknameForm />
        </div>
      )}
    </div>
  );
}
