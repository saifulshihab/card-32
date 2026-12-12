import { useDraggable } from "@dnd-kit/core";
import { Button } from "../../ui/Button";
import { CardFace, type CardSize } from "../../ui/PlayingCard";

interface HandProps {
  cards: readonly number[];
  playable: boolean;
  selected: number | null;
  /** A card whose play is on its way to the server; hidden so it doesn't flash back. */
  pending: number | null;
  onSelect: (card: number | null) => void;
  onPlay: (card: number) => void;
  size?: CardSize;
  /** Cards to outline, e.g. your strongest while you bid. */
  outlined?: (card: number) => boolean;
  /** Overlap the cards in one row on phones (the playing hand); otherwise they wrap. */
  overlap?: boolean;
}

function HandCard({
  card,
  size,
  playable,
  selected,
  outlined,
  pending,
  onClick,
}: {
  card: number;
  size: CardSize;
  playable: boolean;
  selected: boolean;
  outlined: boolean;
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
      className={`relative block rounded-[10px] transition-transform disabled:cursor-default ${
        // Only block touch scrolling over the hand while a card can actually be dragged.
        playable ? "touch-none cursor-grab hover:z-10 hover:-translate-y-2" : ""
      } ${selected ? "z-10 -translate-y-4 hover:-translate-y-4" : ""} ${isDragging ? "opacity-30" : ""} ${pending ? "invisible" : ""}`}
    >
      <CardFace
        value={card}
        size={size}
        className={selected || outlined ? "outline-3 outline-accent outline-offset-2" : ""}
      />
    </button>
  );
}

/**
 * Your cards. When it's your turn, drag one onto the table, or tap it to pick it and tap it
 * again (or press Play) to play it. Works with keyboard: Tab to a card, Enter twice.
 * On phones the cards overlap in one row, so all eight fit across the screen.
 */
export function Hand({
  cards,
  playable,
  selected,
  pending,
  onSelect,
  onPlay,
  size = "hand",
  outlined = () => false,
  overlap = true,
}: HandProps) {
  return (
    <ul
      className={`flex pt-4 ${overlap ? "justify-center sm:flex-wrap sm:gap-2.5" : "flex-wrap gap-2"}`}
      aria-label="Your cards"
    >
      {cards.map((card) => (
        <li key={card} className={overlap ? "-ml-5 first:ml-0 sm:ml-0" : ""}>
          <HandCard
            card={card}
            size={size}
            playable={playable}
            selected={selected === card}
            outlined={outlined(card)}
            pending={pending === card}
            onClick={() => (selected === card ? onPlay(card) : onSelect(card))}
          />
        </li>
      ))}
    </ul>
  );
}

/** Confirms a picked card, or explains how to play one. */
export function PlayControls({
  playable,
  selected,
  onSelect,
  onPlay,
}: Pick<HandProps, "playable" | "selected" | "onSelect" | "onPlay">) {
  if (!playable) return <div className="h-[50px]" aria-hidden />;
  if (selected === null) {
    return (
      <p className="grid h-[50px] place-items-center text-center text-muted text-sm">
        Drag a card onto the table, or tap it twice.
      </p>
    );
  }
  return (
    <div className="flex w-full max-w-sm gap-2">
      <Button variant="primary" size="lg" className="flex-1" onClick={() => onPlay(selected)}>
        Play {selected}
      </Button>
      <Button size="lg" onClick={() => onSelect(null)}>
        Cancel
      </Button>
    </div>
  );
}
