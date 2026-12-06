import type { MatchView } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useEffect, useMemo, useState } from "react";
import type { TablePosition } from "../../lib/seats";
import { play } from "../../net/actions";
import { showError } from "../../net/client";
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
  const [playing, setPlaying] = useState(false);
  const canPlay = myTurnToPlay && !playing;

  // A selection only makes sense while it's your turn and the card is still yours.
  useEffect(() => {
    if (!myTurnToPlay || (selected !== null && !match.you.hand.includes(selected)))
      setSelected(null);
  }, [myTurnToPlay, selected, match.you.hand]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
  );

  const playCard = async (card: number) => {
    if (!canPlay) return;
    setPlaying(true);
    try {
      await play(card);
      setSelected(null);
    } catch (error) {
      showError(error);
    } finally {
      setPlaying(false);
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const card = active.data.current?.["card"];
    if (over?.id === TABLE_DROP_ID && typeof card === "number") void playCard(card);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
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
              <TrickArea match={match} canDrop={canPlay} />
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
            onSelect={setSelected}
            onPlay={(card) => void playCard(card)}
          />
        </div>
      </div>

      <BidDialog open={isMyTurn(match, "bidding")} match={match} seats={seats} />
    </DndContext>
  );
}
