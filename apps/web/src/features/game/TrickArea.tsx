import type { MatchView } from "@card-32/engine";
import { useDroppable } from "@dnd-kit/core";
import { type TablePosition, tablePosition } from "../../lib/seats";
import { TableCard } from "../../ui/PlayingCard";

export const TABLE_DROP_ID = "table";

/** Each played card lands in front of the player who played it. */
const slot: Record<TablePosition, string> = {
  bottom: "col-start-2 row-start-3",
  left: "col-start-1 row-start-2",
  top: "col-start-2 row-start-1",
  right: "col-start-3 row-start-2",
};

export function TrickArea({ match, canDrop }: { match: MatchView; canDrop: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: TABLE_DROP_ID, disabled: !canDrop });
  const resolved = match.phase === "trickComplete";

  return (
    <section
      ref={setNodeRef}
      aria-label="Cards on the table"
      className={`grid size-64 grid-cols-3 grid-rows-3 place-items-center rounded-full transition sm:size-72 ${
        canDrop ? "ring-2 ring-primary-strong/40 ring-dashed" : ""
      } ${isOver ? "bg-primary/15 ring-primary-strong" : ""}`}
    >
      {match.trick.plays.map((p) => {
        const won = resolved && p.seat === match.lastTrickWinner;
        return (
          // Keyed by seat: the same element turns over when the trick is revealed.
          // Each new trick starts from an empty table, so keys never carry over.
          <div
            key={p.seat}
            className={`${slot[tablePosition(p.seat, match.you.seat)]} animate-card-arrive rounded-md transition-opacity duration-300 ${
              won ? "animate-winner" : resolved ? "opacity-50 delay-500" : ""
            }`}
          >
            <TableCard value={p.card} />
          </div>
        );
      })}
      {match.trick.plays.length === 0 && canDrop ? (
        <p className="col-start-2 row-start-2 text-center text-xs text-white/60">
          Play a card here
        </p>
      ) : null}
    </section>
  );
}
