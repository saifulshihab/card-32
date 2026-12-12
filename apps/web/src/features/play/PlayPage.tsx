import { RoomCodeSchema } from "@card-32/protocol";
import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { requestJoin, subscribeLobby } from "../../net/actions";
import { showError } from "../../net/client";
import { useGame } from "../../store/gameStore";
import { Logo } from "../../ui/Logo";
import { AccountMenu } from "./AccountMenu";
import { Lobby } from "./Lobby";
import { NicknameForm } from "./NicknameForm";

/** The room code from an invite link (`?join=CODE`), if it is a valid one. */
function useInvite(): string | null {
  const [params] = useSearchParams();
  const parsed = RoomCodeSchema.safeParse(params.get("join") ?? "");
  return parsed.success ? parsed.data : null;
}

export function PlayPage() {
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const invite = useInvite();
  const asked = useRef(false);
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

  // Arrived by an invite link: once connected, ask that room's host for a seat, once.
  useEffect(() => {
    if (!invite || asked.current || roomCode || !session || connection !== "connected") return;
    asked.current = true;
    setParams({}, { replace: true });
    requestJoin(invite).catch(showError);
  }, [invite, roomCode, session, connection, setParams]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-line border-b bg-panel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-1.5 sm:px-6">
          <Logo />
          <AccountMenu />
        </div>
      </header>
      {session ? (
        <Lobby />
      ) : connection === "connecting" ? (
        <p className="m-auto text-muted">Connecting…</p>
      ) : (
        <div className="grid flex-1 place-items-center px-4 py-8">
          <NicknameForm invite={invite} />
        </div>
      )}
    </div>
  );
}
