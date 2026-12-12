import { type MatchView, TRICKS_PER_HAND } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useEffect, useMemo, useState } from "react";
import type { TablePosition } from "../../lib/seats";
import { play } from "../../net/actions";
import { showError } from "../../net/client";
import { CardFace } from "../../ui/PlayingCard";
import { BidPanel } from "./BidPanel";
import { Hand, PlayControls } from "./Hand";
import {
  biddingOrder,
  bidsSoFar,
  bidTotal,
  isMyTurn,
  type SeatInfo,
  seatInfos,
  statusLine,
} from "./model";
import { HandSummary, MatchResults } from "./Results";
import { SeatPlate } from "./SeatPlate";
import { TABLE_DROP_ID, TrickArea } from "./TrickArea";

type OpponentPosition = Exclude<TablePosition, "bottom">;

/** Where each opponent sits on the table grid (from `sm`). */
const seatArea: Record<OpponentPosition, string> = {
  top: "sm:col-start-2 sm:row-start-1 sm:justify-self-center",
  left: "sm:col-start-1 sm:row-start-2 sm:justify-self-start",
  right: "sm:col-start-3 sm:row-start-2 sm:justify-self-end",
};

/** On phones the opponents sit in one row, in turn order after you. */
const rowOrder: OpponentPosition[] = ["left", "top", "right"];

/** The middle of the table while players bid: how many tricks are spoken for. */
function BiddingCenter({ match, seats }: { match: MatchView; seats: readonly SeatInfo[] }) {
  const made = bidsSoFar(match, seats);
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-4 text-center">
      <span className="text-soft text-sm">Bids so far</span>
      <span className="font-extrabold text-5xl tabular leading-none tracking-tight sm:text-[52px]">
        {bidTotal(match)}{" "}
        <span className="font-semibold text-soft text-xl">of {TRICKS_PER_HAND} tricks</span>
      </span>
      <span className="max-w-[34ch] text-soft text-sm">
        {made || "No bids yet."} {biddingOrder(match, seats)}
      </span>
    </div>
  );
}

export function GameTable({
  room,
  match,
  onDismissResults,
}: {
  room: RoomView;
  match: MatchView;
  onDismissResults: () => void;
}) {
  const seats = useMemo(() => seatInfos(room, match), [room, match]);
  const me = seats.find((s) => s.isYou) as SeatInfo;
  const opponents = rowOrder.flatMap((position) => seats.filter((s) => s.position === position));
  const myTurnToPlay = isMyTurn(match, "playing");
  const myBid = isMyTurn(match, "bidding");
  const bidding = match.phase === "bidding";
  const [selected, setSelected] = useState<number | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const canPlay = myTurnToPlay && playing === null;

  // A selection only makes sense while it's your turn and the card is still yours.
  useEffect(() => {
    if (!myTurnToPlay || (selected !== null && !match.you.hand.includes(selected)))
      setSelected(null);
  }, [myTurnToPlay, selected, match.you.hand]);

  // Pointer events cover mouse, pen and touch. A small distance tells a drag from a tap,
  // without the hold delay a touch sensor would add.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  if (match.phase === "matchComplete") {
    return <MatchResults match={match} room={room} seats={seats} onClose={onDismissResults} />;
  }

  const playCard = async (card: number) => {
    if (!canPlay) return;
    setPlaying(card);
    try {
      await play(card);
      setSelected(null);
    } catch (error) {
      showError(error);
    } finally {
      setPlaying(null);
    }
  };

  const cardOf = (data: Record<string, unknown> | undefined) =>
    typeof data?.["card"] === "number" ? data["card"] : null;

  const onDragStart = ({ active }: DragStartEvent) => setDragging(cardOf(active.data.current));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const card = cardOf(active.data.current);
    if (over?.id === TABLE_DROP_ID && card !== null) void playCard(card);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      {/* At least as tall as the space under the header: the felt takes what the hand leaves. */}
      <div className="mx-auto flex min-h-full w-full max-w-[77.5rem] flex-col gap-3.5 pb-6">
        {/*
          Phones: one column (opponents in a row, then the trick, then you).
          From `sm`: a table with the opponents around the trick. The opponents' wrapper
          switches to `display: contents` so its children join the table grid.
        */}
        <div className="felt mx-2.5 mt-2.5 flex flex-1 flex-col items-center justify-between gap-2.5 rounded-3xl p-3 sm:mx-5 sm:mt-5 sm:grid sm:min-h-[31rem] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:grid-rows-[auto_1fr_auto] sm:items-center sm:gap-2 sm:rounded-[40px] sm:p-6">
          <div className="grid w-full grid-cols-3 gap-1.5 sm:contents">
            {opponents.map((s) => (
              <div key={s.seat} className={`min-w-0 ${seatArea[s.position as OpponentPosition]}`}>
                <SeatPlate info={s} bidding={bidding} />
              </div>
            ))}
          </div>

          <div className="grid w-full place-items-center sm:col-start-2 sm:row-start-2 sm:w-auto">
            {match.phase === "handComplete" ? (
              <HandSummary match={match} seats={seats} />
            ) : bidding ? (
              <BiddingCenter match={match} seats={seats} />
            ) : (
              <TrickArea
                match={match}
                seats={seats}
                canDrop={canPlay}
                revealDelayMs={room.settings.revealDelayMs}
              />
            )}
          </div>

          <div className="sm:col-start-2 sm:row-start-3 sm:self-end">
            <SeatPlate info={me} bidding={bidding} />
          </div>
        </div>

        {myBid ? (
          <BidPanel match={match} />
        ) : (
          <div className="flex flex-col items-center gap-3 px-3">
            <p
              aria-live="polite"
              className={`rounded-full px-4.5 py-2 text-center text-[15px] sm:text-base ${
                myTurnToPlay ? "border border-accent/50 bg-accent/12 text-fg" : "text-soft"
              }`}
            >
              {statusLine(match, seats)}
            </p>
            <Hand
              cards={match.you.hand}
              playable={canPlay}
              selected={selected}
              pending={playing}
              onSelect={setSelected}
              onPlay={(card) => void playCard(card)}
            />
            <PlayControls
              playable={canPlay}
              selected={selected}
              onSelect={setSelected}
              onPlay={(card) => void playCard(card)}
            />
          </div>
        )}
      </div>

      {/* The card under the pointer while dragging. No drop animation: a dropped card is played. */}
      <DragOverlay dropAnimation={null}>
        {dragging === null ? null : (
          <CardFace value={dragging} size="lg" className="cursor-grabbing shadow-2xl" />
        )}
      </DragOverlay>
    </DndContext>
  );
}
