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

const seatArea: Record<Exclude<TablePosition, "bottom">, string> = {
  top: "col-start-2 row-start-1 self-start",
  left: "col-start-1 row-start-2 justify-self-start",
  right: "col-start-3 row-start-2 justify-self-end",
};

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
        <div className="felt relative m-2 grid min-h-[26rem] flex-1 grid-cols-[1fr_auto_1fr] grid-rows-[auto_1fr_auto] items-center gap-2 rounded-[2.5rem] p-6 sm:m-4">
          <p className="absolute top-5 left-7 text-sm text-white/70 tabular">
            Hand {match.handNumber} of {match.handsPerMatch}
            {match.phase === "handComplete" || match.phase === "matchComplete" ? null : (
              <>
                <br />
                Trick {currentTrickNumber(match)} of 8
              </>
            )}
          </p>

          {seats
            .filter((s) => !s.isYou)
            .map((s) => (
              <div
                key={s.seat}
                className={seatArea[s.position as Exclude<TablePosition, "bottom">]}
              >
                <SeatPlate info={s} />
              </div>
            ))}

          <div className="col-start-2 row-start-2 grid place-items-center">
            {match.phase === "handComplete" ? (
              <HandSummary match={match} seats={seats} />
            ) : match.phase === "matchComplete" ? (
              <Standings match={match} room={room} seats={seats} onClose={onDismissResults} />
            ) : (
              <TrickArea match={match} canDrop={canPlay} />
            )}
          </div>

          <div className="col-start-2 row-start-3 self-end">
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
