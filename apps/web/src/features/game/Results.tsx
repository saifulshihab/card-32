import type { MatchView, Standing } from "@card-32/engine";
import { type RoomView, TIMING } from "@card-32/protocol";
import { Trophy } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { useNow } from "../../lib/time";
import { startMatch } from "../../net/actions";
import { showError } from "../../net/client";
import { Button } from "../../ui/Button";
import { bidResult, displayName, formatPoints, formatScore, type SeatInfo } from "./model";

const tableClass =
  "w-full border-separate border-spacing-0 overflow-clip rounded-xl border border-line bg-[#0f1c18] text-[15px] tabular [&_td]:border-line-soft [&_td]:border-b [&_td]:px-3 [&_td]:py-2.5 [&_th]:border-line-soft [&_th]:border-b [&_th]:px-3 [&_th]:py-2.5 [&_thead_th]:bg-raised [&_thead_th]:font-semibold [&_thead_th]:text-[13px] [&_thead_th]:text-muted [&_tr:last-child>*]:border-b-0";

const pointsClass = (points: number) => (points < 0 ? "text-coral" : "text-accent");

/** Shown on the table between hands, with a countdown to the next deal. */
export function HandSummary({ match, seats }: { match: MatchView; seats: readonly SeatInfo[] }) {
  const [dealAt] = useState(() => Date.now() + TIMING.handSummaryMs);
  const now = useNow();
  const hand = match.lastHand;
  if (!hand) return null;
  const last = hand.handNumber === match.handsPerMatch;
  const seconds = Math.max(0, Math.ceil((dealAt - now) / 1000));
  const rows = [...seats].sort((a, b) => b.score - a.score);

  return (
    <section
      aria-label="Hand results"
      className="animate-card-arrive flex w-full max-w-[36rem] flex-col gap-3.5 rounded-[20px] border border-line bg-panel/95 p-4 shadow-2xl backdrop-blur sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-extrabold text-2xl tracking-tight">
          Hand {hand.handNumber} of {match.handsPerMatch}
        </h2>
        <span className="text-muted text-sm">After the hand</span>
      </div>
      <table className={tableClass}>
        <thead>
          <tr>
            <th scope="col" className="w-[26%] text-left">
              Player
            </th>
            <th scope="col" className="hidden w-[10%] text-right sm:table-cell">
              Bid
            </th>
            <th scope="col" className="hidden w-[10%] text-right sm:table-cell">
              Won
            </th>
            <th scope="col" className="w-[22%] text-left">
              Result
            </th>
            <th scope="col" className="w-[16%] text-right">
              Points
            </th>
            <th scope="col" className="w-[16%] text-right">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const points = hand.points[s.seat];
            const result = bidResult(hand.bids[s.seat], hand.tricksWon[s.seat]);
            return (
              <tr key={s.seat}>
                <th scope="row" className="max-w-24 truncate text-left font-bold">
                  {displayName(s)}
                </th>
                <td className="hidden text-right sm:table-cell">{hand.bids[s.seat]}</td>
                <td className="hidden text-right sm:table-cell">{hand.tricksWon[s.seat]}</td>
                <td>
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold text-[13px] ${
                      result.made ? "bg-accent/15 text-accent" : "bg-coral/15 text-coral"
                    }`}
                  >
                    {result.label}
                  </span>
                </td>
                <td className={`text-right font-extrabold ${pointsClass(points)}`}>
                  {formatPoints(points)}
                </td>
                <td className="text-right font-extrabold">{formatScore(s.score)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {match.phase === "handComplete" ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-muted text-sm" aria-live="polite">
            {last
              ? `Final standings in ${seconds} ${seconds === 1 ? "second" : "seconds"}`
              : `Hand ${hand.handNumber + 1} is dealt in ${seconds} ${seconds === 1 ? "second" : "seconds"}`}
          </p>
          <span aria-hidden className="h-[5px] overflow-hidden rounded-full bg-line-soft">
            <span
              className="animate-countdown block h-full bg-accent"
              style={{ "--countdown-ms": `${TIMING.handSummaryMs}ms` } as CSSProperties}
            />
          </span>
        </div>
      ) : null}
    </section>
  );
}

/** "You win with 73 points", or a tie between everyone ranked first. */
function headline(winners: readonly SeatInfo[], score: number): string {
  const points = `${formatScore(score)} ${Math.abs(score) === 1 ? "point" : "points"}`;
  const [only] = winners;
  if (winners.length === 1 && only) {
    return only.isYou ? `You win with ${points}` : `${only.nickname} wins with ${points}`;
  }
  const names = winners.map((w) => displayName(w));
  const list = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${list} tie with ${points}`;
}

/** "1 point ahead of bob, after 5 hands." */
function margin(standings: readonly Standing[], seats: readonly SeatInfo[], hands: number): string {
  const after = `after ${hands} ${hands === 1 ? "hand" : "hands"}`;
  const [first] = standings;
  const runnerUp = standings.find((s) => s.rank > 1);
  if (!first || !runnerUp || standings.filter((s) => s.rank === 1).length > 1) {
    return `${after.charAt(0).toUpperCase()}${after.slice(1)}.`;
  }
  const gap = first.score - runnerUp.score;
  const name = seats.find((s) => s.seat === runnerUp.seat);
  const who = name ? (name.isYou ? "you" : name.nickname) : "the next player";
  return `${gap} ${gap === 1 ? "point" : "points"} ahead of ${who}, ${after}.`;
}

/** The end of the match: the winner, every hand's points, and a rematch for the host. */
export function MatchResults({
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
  const standings = match.standings ?? [];
  const bySeat = new Map(seats.map((s) => [s.seat, s]));
  const winners = standings.filter((s) => s.rank === 1).flatMap((s) => bySeat.get(s.seat) ?? []);
  const youWon = winners.some((w) => w.isYou);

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
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <section
        aria-label="Final standings"
        className="animate-card-arrive flex flex-col gap-4 rounded-[20px] border border-line bg-panel p-4 sm:p-5"
      >
        <div className="flex items-center gap-4">
          <span
            className={`grid size-16 shrink-0 place-items-center rounded-2xl ${youWon ? "bg-accent/15 text-accent" : "bg-raised text-gold"}`}
          >
            <Trophy className="size-8" aria-hidden />
          </span>
          <div>
            <h2 className="font-extrabold text-[28px] leading-tight tracking-tight sm:text-[34px]">
              {headline(winners, standings[0]?.score ?? 0)}
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              {margin(standings, seats, match.history.length)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th scope="col" className="text-left">
                  Player
                </th>
                {match.history.map((h) => (
                  <th key={h.handNumber} scope="col" className="whitespace-nowrap text-right">
                    Hand {h.handNumber}
                  </th>
                ))}
                <th scope="col" className="text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s) => {
                const info = bySeat.get(s.seat);
                const lead = s.rank === 1 ? "bg-accent/10" : "";
                return (
                  <tr key={s.playerId}>
                    <th scope="row" className={`whitespace-nowrap text-left font-bold ${lead}`}>
                      {s.rank}. {info ? displayName(info) : "Player left"}
                    </th>
                    {match.history.map((h) => {
                      const points = h.points[s.seat];
                      return (
                        <td
                          key={h.handNumber}
                          className={`text-right ${lead} ${points < 0 ? "text-coral" : ""}`}
                        >
                          {formatScore(points)}
                        </td>
                      );
                    })}
                    <td className={`text-right font-extrabold ${lead}`}>{formatScore(s.score)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {room.youAreHost ? (
            <Button
              variant="primary"
              size="lg"
              className="flex-[1_1_12rem]"
              busy={starting}
              disabled={!ready}
              onClick={rematch}
            >
              Play again
            </Button>
          ) : null}
          <Button size="lg" className="flex-[1_1_12rem]" onClick={onClose}>
            Back to the room
          </Button>
        </div>
        {room.youAreHost && !ready ? (
          <p className="text-muted text-xs">A rematch needs all four players at the table.</p>
        ) : null}
      </section>
    </div>
  );
}
