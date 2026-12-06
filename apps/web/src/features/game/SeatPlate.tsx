import { Crown } from "lucide-react";
import { CardBack } from "../../ui/PlayingCard";
import type { SeatInfo } from "./model";

/** A player's place at the table: who they are, their bid against tricks won, and their score. */
export function SeatPlate({ info }: { info: SeatInfo }) {
  const made = info.bid !== null && info.tricksWon >= info.bid;
  return (
    <div className="flex flex-col items-center gap-2">
      {!info.isYou && info.cardCount > 0 ? (
        <div className="flex -space-x-6" role="img" aria-label={`${info.cardCount} cards`}>
          {Array.from({ length: info.cardCount }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: identical face-down cards
            <CardBack key={i} size="sm" />
          ))}
        </div>
      ) : null}
      <div
        className={`min-w-36 rounded-xl border-2 bg-zinc-900/90 px-3 py-2 text-center shadow-lg transition ${
          info.isTurn ? "border-primary-strong shadow-primary/30" : "border-transparent"
        } ${info.connected ? "" : "opacity-60"}`}
      >
        <p className="flex items-center justify-center gap-1.5 font-semibold text-sm">
          {info.isHost ? <Crown className="size-3.5 text-amber-300" aria-label="Host" /> : null}
          <span className="max-w-28 truncate">{info.isYou ? "You" : info.nickname}</span>
          {info.isDealer ? (
            <span className="rounded bg-zinc-700 px-1 text-[10px] text-zinc-300" title="Dealer">
              Dealer
            </span>
          ) : null}
        </p>
        <dl className="mt-1 grid grid-cols-3 gap-2 text-xs tabular">
          <div>
            <dt className="text-zinc-400">Bid</dt>
            <dd className="font-bold">{info.bid ?? "–"}</dd>
          </div>
          <div>
            <dt className="text-zinc-400">Won</dt>
            <dd
              className={`font-bold ${info.bid === null ? "" : made ? "text-primary-strong" : ""}`}
            >
              {info.tricksWon}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-400">Score</dt>
            <dd className="font-bold">{info.score}</dd>
          </div>
        </dl>
        {info.connected ? null : <p className="mt-1 text-[11px] text-amber-300">Reconnecting…</p>}
      </div>
    </div>
  );
}
