import { CARDS_PER_SEAT, DECK_SIZE } from "./constants";
import { shuffle } from "./rng";
import { mapSeats } from "./seats";
import type { Card, Play, Quad, Rng, Seat } from "./types";

export const FULL_DECK: readonly Card[] = Array.from({ length: DECK_SIZE }, (_, i) => i + 1);

export const isCard = (value: unknown): value is Card =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= DECK_SIZE;

/** Shuffles the deck and deals `CARDS_PER_SEAT` cards to each seat, each hand sorted ascending. */
export function deal(rng: Rng): Quad<readonly Card[]> {
  const deck = shuffle(FULL_DECK, rng);
  return mapSeats((seat) =>
    deck.slice(seat * CARDS_PER_SEAT, (seat + 1) * CARDS_PER_SEAT).sort((a, b) => a - b),
  );
}

/** The seat that played the highest card. `plays` must not be empty. */
export function trickWinner(plays: readonly Play[]): Seat {
  return plays.reduce((best, play) => (play.card > best.card ? play : best)).seat;
}
