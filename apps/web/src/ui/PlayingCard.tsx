import { DECK_SIZE } from "@card-32/engine";
import { type HTMLAttributes, useEffect, useState } from "react";

export type CardSize = "sm" | "md" | "lg";

const sizes: Record<CardSize, { box: string; numeral: string; corner: string }> = {
  sm: { box: "h-12 w-8 rounded", numeral: "text-base", corner: "hidden" },
  md: { box: "h-20 w-14 rounded-md", numeral: "text-2xl", corner: "text-[10px]" },
  lg: { box: "h-28 w-20 rounded-lg", numeral: "text-4xl", corner: "text-xs" },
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
      className={`relative flex select-none items-center justify-center bg-card text-ink shadow-md ${s.box} ${className}`}
      {...props}
    >
      <span className={`absolute top-1 left-1.5 font-semibold tabular leading-none ${s.corner}`}>
        {value}
      </span>
      <span className={`font-extrabold tabular leading-none ${s.numeral}`}>{value}</span>
      <span
        aria-hidden
        className="absolute right-1.5 bottom-1.5 left-1.5 h-1 overflow-hidden rounded-full bg-zinc-200"
      >
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${(value / DECK_SIZE) * 100}%` }}
        />
      </span>
    </div>
  );
}

export function CardBack({ size = "md", className = "" }: { size?: CardSize; className?: string }) {
  return (
    <div
      aria-hidden
      className={`card-back border border-white/20 shadow-md ${sizes[size].box} ${className}`}
    />
  );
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
