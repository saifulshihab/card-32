import { DECK_SIZE } from "@card-32/engine";
import { type HTMLAttributes, useEffect, useState } from "react";

/** `hand` is smaller on phones, so eight overlapping cards fit across the screen. */
export type CardSize = "sm" | "md" | "lg" | "hand" | "xl";

const sizes: Record<CardSize, { box: string; numeral: string; corner: string; bar: string }> = {
  sm: { box: "h-[42px] w-[30px] rounded", numeral: "text-sm", corner: "hidden", bar: "hidden" },
  md: {
    box: "h-20 w-14 rounded-lg",
    numeral: "text-[28px]",
    corner: "top-1 left-1.5 text-[10px]",
    bar: "inset-x-1.5 bottom-1.5 h-[3px]",
  },
  lg: {
    box: "h-28 w-20 rounded-[10px]",
    numeral: "text-[40px] tracking-tight",
    corner: "top-1.5 left-2 text-xs",
    bar: "inset-x-2 bottom-2 h-1",
  },
  hand: {
    box: "h-[92px] w-16 rounded-[9px] sm:h-28 sm:w-20 sm:rounded-[10px]",
    numeral: "text-[30px] sm:text-[40px] sm:tracking-tight",
    corner: "top-1 left-1.5 text-xs sm:top-1.5 sm:left-2",
    bar: "inset-x-1.5 bottom-1.5 h-[3px] sm:inset-x-2 sm:bottom-2 sm:h-1",
  },
  xl: {
    box: "h-32 w-[92px] rounded-xl",
    numeral: "text-5xl tracking-tight",
    corner: "top-2 left-2.5 text-sm",
    bar: "inset-x-2.5 bottom-2.5 h-[5px]",
  },
};

interface CardFaceProps extends HTMLAttributes<HTMLDivElement> {
  value: number;
  size?: CardSize;
}

/**
 * A card face. The bar along the bottom shows the card's strength (its value out of 32),
 * which is the one thing that matters about a card in this game.
 */
export function CardFace({ value, size = "md", className = "", ...props }: CardFaceProps) {
  const s = sizes[size];
  return (
    <div
      className={`relative flex select-none items-center justify-center bg-card text-ink shadow-[0_6px_16px_rgb(0_0_0/0.45)] ${s.box} ${className}`}
      {...props}
    >
      <span className={`absolute font-bold tabular leading-none ${s.corner}`}>{value}</span>
      <span className={`font-extrabold tabular leading-none ${s.numeral}`}>{value}</span>
      <span aria-hidden className={`absolute overflow-hidden rounded-full bg-[#e2e8e4] ${s.bar}`}>
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${(value / DECK_SIZE) * 100}%` }}
        />
      </span>
    </div>
  );
}

export function CardBack({ size = "md", className = "" }: { size?: CardSize; className?: string }) {
  return <div aria-hidden className={`card-back ${sizes[size].box} ${className}`} />;
}

/**
 * A card on the table. It lies face down while `value` is null, and turns over once the value
 * is known (the v1 reveal). It always starts face down and flips on the next frame, so a card
 * that arrives already revealed (the fourth card of a trick) still turns over with the others.
 */
export function TableCard({ value, size = "md" }: { value: number | null; size?: CardSize }) {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (value === null) {
      setRevealed(false);
      return;
    }
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <div className={`flip ${sizes[size].box}`} data-revealed={revealed}>
      <span className="sr-only">{value === null ? "Face-down card" : `Card ${value}`}</span>
      <div className="flip-inner" aria-hidden>
        <CardBack size={size} className="flip-face" />
        {value === null ? null : (
          <CardFace value={value} size={size} className="flip-face flip-face-front" />
        )}
      </div>
    </div>
  );
}
