import { useDraggable } from "@dnd-kit/core";
import { CardFace } from "../../ui/PlayingCard";

interface HandProps {
  cards: readonly number[];
  playable: boolean;
  selected: number | null;
  /** A card whose play is on its way to the server; hidden so it doesn't flash back. */
  pending: number | null;
  onSelect: (card: number | null) => void;
  onPlay: (card: number) => void;
}

function HandCard({
  card,
  playable,
  selected,
  pending,
  onClick,
}: {
  card: number;
  playable: boolean;
  selected: boolean;
  pending: boolean;
  onClick: () => void;
}) {
  // The card itself never moves: while dragging, a copy in the DragOverlay follows the pointer
  // and this one stays behind as a faint placeholder.
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `card-${card}`,
    data: { card },
    disabled: !playable,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      onClick={onClick}
      disabled={!playable}
      aria-pressed={selected}
      aria-label={selected ? `Play ${card}` : `Card ${card}`}
      className={`rounded-md transition-transform disabled:cursor-default ${
        // Only block touch scrolling over the hand while a card can actually be dragged.
        playable ? "touch-none cursor-grab hover:-translate-y-2" : ""
      } ${selected ? "-translate-y-4" : ""} ${isDragging ? "opacity-30" : ""} ${pending ? "invisible" : ""}`}
    >
      <CardFace
        value={card}
        size="lg"
        className={`${selected ? "ring-3 ring-primary-strong" : ""} ${playable ? "" : "brightness-90"}`}
      />
    </button>
  );
}

/**
 * Your cards. When it's your turn, drag one onto the table, or tap it to pick it and tap it
 * again (or press Play) to play it. Works with keyboard: Tab to a card, Enter twice.
 */
export function Hand({ cards, playable, selected, pending, onSelect, onPlay }: HandProps) {
  return (
    <div className="flex flex-col items-center gap-3">
      <ul className="flex flex-wrap justify-center gap-1.5 sm:gap-2" aria-label="Your cards">
        {cards.map((card) => (
          <li key={card}>
            <HandCard
              card={card}
              playable={playable}
              selected={selected === card}
              pending={pending === card}
              onClick={() => (selected === card ? onPlay(card) : onSelect(card))}
            />
          </li>
        ))}
      </ul>
      <div className="h-9">
        {playable && selected !== null ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onPlay(selected)}
              className="rounded-md bg-primary px-4 py-2 font-semibold text-sm hover:bg-primary-strong"
            >
              Play {selected}
            </button>
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="rounded-md px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
