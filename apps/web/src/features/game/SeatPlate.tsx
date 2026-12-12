import { Crown } from "lucide-react";
import type { ReactNode } from "react";
import { CardBack } from "../../ui/PlayingCard";
import { displayName, formatScore, type SeatInfo, seatColour } from "./model";

/** One circle per trick bid, filled as tricks are won; tricks over the bid show lighter. */
function BidPips({ bid, won }: { bid: number; won: number }) {
  const count = Math.max(bid, won);
  return (
    <span className="flex gap-1" role="img" aria-label={`${won} won`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: pips are positions, not items
          key={i}
          className={`size-2 rounded-full sm:size-2.5 ${
            i < won ? (i < bid ? "bg-accent" : "bg-accent-soft") : "border-2 border-pip"
          }`}
        />
      ))}
    </span>
  );
}

function Tag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full px-1.5 py-px text-[10px] sm:px-2 sm:text-[11px] ${
        strong ? "bg-accent font-bold text-ink" : "bg-raised text-soft"
      }`}
    >
      {children}
    </span>
  );
}

/**
 * A player's place at the table: who they are, their bid with the tricks won so far, and their
 * score. On phones it is compact (three sit in a row); from `sm` the face-down hand shows above.
 */
export function SeatPlate({ info, bidding }: { info: SeatInfo; bidding: boolean }) {
  const showCards = !info.isYou && info.cardCount > 0;
  const highlight = info.isYou || info.isTurn;
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      {showCards ? <CardBack size="sm" className="hidden sm:block" /> : null}
      <div
        // The finished trick's cards fly here when this player wins it.
        data-seat-plate={info.seat}
        className={`w-full rounded-[14px] bg-ground/90 px-2 py-1.5 shadow-[0_8px_20px_rgb(0_0_0/0.4)] transition sm:w-auto sm:min-w-44 sm:px-3.5 sm:py-2.5 ${
          highlight ? "border-2 border-accent" : "border border-line"
        } ${info.isTurn ? "ring-6 ring-accent/20" : ""} ${info.connected ? "" : "opacity-60"}`}
      >
        <p className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span
            aria-hidden
            className={`grid size-5 shrink-0 place-items-center rounded-full font-extrabold text-[10px] text-ink sm:size-7 sm:text-[13px] ${seatColour[info.position]}`}
          >
            {info.nickname.charAt(0).toUpperCase()}
          </span>
          <span className="truncate font-bold text-sm sm:max-w-28 sm:text-base">
            {displayName(info)}
          </span>
          {info.isHost ? <Crown className="size-3.5 shrink-0 text-gold" aria-label="Host" /> : null}
          {info.isYou && info.isTurn ? <Tag strong>Your turn</Tag> : null}
          {info.isLeader ? <Tag>Led</Tag> : null}
          {info.isDealer ? (
            <Tag>
              <span aria-hidden className="sm:hidden">
                D
              </span>
              <span className="sr-only sm:not-sr-only">Dealer</span>
            </Tag>
          ) : null}
        </p>
        <dl className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-muted text-xs tabular sm:mt-2 sm:text-[13px]">
          <div className="flex items-center gap-1.5">
            {info.bid === null ? (
              <>
                <dt className="sr-only">Bid</dt>
                <dd>{bidding ? "Not bid yet" : "No bid"}</dd>
              </>
            ) : (
              <>
                <dt>Bid</dt>
                <dd className="flex items-center gap-1.5 font-semibold text-fg">
                  {info.bid}
                  <BidPips bid={info.bid} won={info.tricksWon} />
                </dd>
              </>
            )}
          </div>
          <div>
            <dt className="sr-only">Score</dt>
            <dd>
              <b className="text-fg">{formatScore(info.score)}</b> pts
            </dd>
          </div>
        </dl>
        {showCards ? (
          <p className="mt-0.5 text-[11px] text-muted sm:mt-1 sm:text-xs">
            <span role="img" aria-label={`${info.cardCount} cards`}>
              {info.cardCount}
            </span>{" "}
            {info.cardCount === 1 ? "card" : "cards"} left
          </p>
        ) : null}
        {info.connected ? null : <p className="mt-1 text-[11px] text-gold">Reconnecting…</p>}
      </div>
    </div>
  );
}
