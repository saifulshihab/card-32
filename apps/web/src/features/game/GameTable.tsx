import type { MatchView } from "@card-32/engine";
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
import { BidDialog } from "./BidDialog";
import { Hand } from "./Hand";
import { currentTrickNumber, isMyTurn, type SeatInfo, seatInfos, statusLine } from "./model";
import { HandSummary, Standings } from "./Results";
import { SeatPlate } from "./SeatPlate";
import { TABLE_DROP_ID, TrickArea } from "./TrickArea";

type OpponentPosition = Exclude<TablePosition, "bottom">;

/** Where each opponent sits on the table grid (from `sm`). */
const seatArea: Record<OpponentPosition, string> = {
  top: "sm:col-start-2 sm:row-start-1 sm:self-start",
  left: "sm:col-start-1 sm:row-start-2 sm:justify-self-start",
  right: "sm:col-start-3 sm:row-start-2 sm:justify-self-end",
};

/** On phones the opponents sit in one row, in turn order after you. */
const rowOrder: OpponentPosition[] = ["left", "top", "right"];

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
      <div className="flex h-full min-h-0 flex-col">
        {/*
          Phones: one column (opponents in a row, then the trick, then you).
          From `sm`: a table with the opponents around the trick. The opponents' wrapper
          switches to `display: contents` so its children join the table grid.
        */}
        <div className="felt relative m-2 flex flex-1 flex-col items-center gap-3 rounded-3xl p-3 sm:m-4 sm:grid sm:min-h-104 sm:grid-cols-[1fr_auto_1fr] sm:grid-rows-[auto_1fr_auto] sm:gap-2 sm:rounded-[2.5rem] sm:p-6">
          <p className="self-start text-white/70 text-xs tabular sm:absolute sm:top-5 sm:left-7 sm:text-sm">
            Hand {match.handNumber} of {match.handsPerMatch}
            {match.phase === "handComplete" || match.phase === "matchComplete" ? null : (
              <>
                <br className="hidden sm:inline" />
                <span className="sm:hidden">, </span>
                Trick {currentTrickNumber(match)} of 8
              </>
            )}
          </p>

          <div className="grid w-full grid-cols-3 gap-1.5 sm:contents">
            {opponents.map((s) => (
              <div key={s.seat} className={`min-w-0 ${seatArea[s.position as OpponentPosition]}`}>
                <SeatPlate info={s} />
              </div>
            ))}
          </div>

          <div className="grid w-full place-items-center sm:col-start-2 sm:row-start-2 sm:w-auto">
            {match.phase === "handComplete" ? (
              <HandSummary match={match} seats={seats} />
            ) : match.phase === "matchComplete" ? (
              <Standings match={match} room={room} seats={seats} onClose={onDismissResults} />
            ) : (
              <TrickArea
                match={match}
                canDrop={canPlay}
                revealDelayMs={room.settings.revealDelayMs}
              />
            )}
          </div>

          <div className="sm:col-start-2 sm:row-start-3 sm:self-end">
            <SeatPlate info={me} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 px-2 pb-4">
          <p
            aria-live="polite"
            className={`text-center text-sm ${myTurnToPlay ? "font-semibold text-primary-strong" : "text-zinc-300"}`}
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
        </div>
      </div>

      <BidDialog open={isMyTurn(match, "bidding")} match={match} seats={seats} />

      {/* The card under the pointer while dragging. No drop animation: a dropped card is played. */}
      <DragOverlay dropAnimation={null}>
        {dragging === null ? null : (
          <CardFace value={dragging} size="lg" className="cursor-grabbing shadow-2xl" />
        )}
      </DragOverlay>
    </DndContext>
  );
}
