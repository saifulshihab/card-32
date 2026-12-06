import type { MatchView } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { useState } from "react";
import { startMatch } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { formatPoints, type SeatInfo } from "./model";

const panel =
  "animate-card-arrive w-full max-w-[26rem] rounded-xl border border-zinc-700 bg-zinc-900/95 p-5 shadow-2xl backdrop-blur";

/** Shown on the table between hands. */
export function HandSummary({ match, seats }: { match: MatchView; seats: readonly SeatInfo[] }) {
  const hand = match.lastHand;
  if (!hand) return null;
  return (
    <section className={panel} aria-label="Hand results">
      <h2 className="mb-3 font-extrabold text-lg">
        Hand {hand.handNumber} of {match.handsPerMatch}
      </h2>
      <table className="w-full text-sm tabular">
        <thead className="text-left text-zinc-400">
          <tr>
            <th className="pb-2 font-semibold">Player</th>
            <th className="pb-2 font-semibold">Bid</th>
            <th className="pb-2 font-semibold">Won</th>
            <th className="pb-2 text-right font-semibold">Points</th>
            <th className="pb-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((s) => {
            const points = hand.points[s.seat];
            return (
              <tr key={s.seat} className="border-zinc-800 border-t">
                <td className="max-w-24 truncate py-1.5">{s.isYou ? "You" : s.nickname}</td>
                <td>{hand.bids[s.seat]}</td>
                <td>{hand.tricksWon[s.seat]}</td>
                <td
                  className={`text-right font-semibold ${points >= 0 ? "text-primary-strong" : "text-red-400"}`}
                >
                  {formatPoints(points)}
                </td>
                <td className="text-right">{s.score}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {match.phase === "handComplete" ? (
        <p className="mt-3 text-xs text-zinc-400">
          {hand.handNumber === match.handsPerMatch
            ? "Final standings in a few seconds."
            : "The next hand starts in a few seconds."}
        </p>
      ) : null}
    </section>
  );
}

/** Final standings. The host can start a rematch if all four players are still here. */
export function Standings({
  match,
  room,
  seats,
  onClose,
}: {
  match: MatchView;
  room: RoomView;
  seats: readonly SeatInfo[];
  onClose: () => void;
}) {
  const [starting, setStarting] = useState(false);
  const ready = room.members.length === 4 && room.members.every((m) => m.connected);
  const byPlayer = new Map(seats.map((s) => [s.playerId, s]));

  const rematch = async () => {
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
    <section className={panel} aria-label="Final standings">
      <h2 className="gradient-text mb-4 w-max font-extrabold text-2xl">Match over</h2>
      <ol className="mb-5 flex flex-col gap-2">
        {(match.standings ?? []).map((s) => {
          const info = byPlayer.get(s.playerId);
          return (
            <li
              key={s.playerId}
              className={`flex items-center justify-between rounded-lg px-3 py-2 ${s.rank === 1 ? "bg-primary/20" : "bg-zinc-800"}`}
            >
              <span className="flex items-center gap-3">
                <span className="w-5 font-extrabold text-zinc-400 tabular">{s.rank}</span>
                <span className="font-semibold">
                  {info?.isYou ? "You" : (info?.nickname ?? "Player left")}
                </span>
              </span>
              <span className="font-bold tabular">{s.score}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {room.youAreHost ? (
          <Button
            variant="primary"
            className="flex-1"
            busy={starting}
            disabled={!ready}
            onClick={rematch}
          >
            Play again
          </Button>
        ) : null}
        <Button className="flex-1" onClick={onClose}>
          Back to the room
        </Button>
      </div>
      {room.youAreHost && !ready ? (
        <p className="mt-3 text-xs text-zinc-400">A rematch needs all four players at the table.</p>
      ) : null}
    </section>
  );
}
