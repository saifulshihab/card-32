import { Crown } from "lucide-react";
import { CardBack } from "../../ui/PlayingCard";
import type { SeatInfo } from "./model";

/**
 * A player's place at the table: who they are, their bid against tricks won, and their score.
 * On phones it is compact (three sit in a row); from `sm` it shows the face-down hand.
 */
export function SeatPlate({ info }: { info: SeatInfo }) {
  const made = info.bid !== null && info.tricksWon >= info.bid;
  const showCards = !info.isYou && info.cardCount > 0;
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      {showCards ? (
        <div
          className="hidden -space-x-6 sm:flex"
          role="img"
          aria-label={`${info.cardCount} cards`}
        >
          {Array.from({ length: info.cardCount }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: identical face-down cards
            <CardBack key={i} size="sm" />
          ))}
        </div>
      ) : null}
      <div
        // The finished trick's cards fly here when this player wins it.
        data-seat-plate={info.seat}
        className={`w-full rounded-xl border-2 bg-zinc-900/90 px-1.5 py-1.5 text-center shadow-lg transition sm:w-auto sm:min-w-36 sm:px-3 sm:py-2 ${
          info.isTurn ? "border-primary-strong shadow-primary/30" : "border-transparent"
        } ${info.connected ? "" : "opacity-60"}`}
      >
        <p className="flex min-w-0 items-center justify-center gap-1 font-semibold text-sm sm:gap-1.5">
          {info.isHost ? (
            <Crown className="size-3.5 shrink-0 text-amber-300" aria-label="Host" />
          ) : null}
          <span className="truncate sm:max-w-28">{info.isYou ? "You" : info.nickname}</span>
          {info.isDealer ? (
            <span
              className="shrink-0 rounded bg-zinc-700 px-1 text-[10px] text-zinc-300"
              title="Dealer"
            >
              <span aria-hidden className="sm:hidden">
                D
              </span>
              <span className="sr-only sm:not-sr-only">Dealer</span>
            </span>
          ) : null}
        </p>
        <dl className="mt-1 grid grid-cols-3 gap-1 text-xs tabular sm:gap-2">
          <div>
            <dt className="text-zinc-400">Bid</dt>
            <dd className="font-bold">{info.bid ?? "–"}</dd>
          </div>
          <div>
            <dt className="text-zinc-400">Won</dt>
            <dd className={`font-bold ${made ? "text-primary-strong" : ""}`}>{info.tricksWon}</dd>
          </div>
          <div>
            <dt className="text-zinc-400">Score</dt>
            <dd className="font-bold">{info.score}</dd>
          </div>
        </dl>
        {showCards ? (
          <p className="mt-1 text-[11px] text-zinc-400 sm:hidden">{info.cardCount} cards</p>
        ) : null}
        {info.connected ? null : <p className="mt-1 text-[11px] text-amber-300">Reconnecting…</p>}
      </div>
    </div>
  );
}
