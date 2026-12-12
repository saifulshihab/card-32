import { SEAT_COUNT } from "./constants";
import type { PlayerId, Quad, Seat } from "./types";

export const SEATS: Quad<Seat> = [0, 1, 2, 3];

/** The next seat clockwise. */
export const nextSeat = (seat: Seat): Seat => ((seat + 1) % SEAT_COUNT) as Seat;

export const mapSeats = <T>(fn: (seat: Seat) => T): Quad<T> => [fn(0), fn(1), fn(2), fn(3)];

/** A copy of `quad` with one seat's value replaced. */
export const setSeat = <T>(quad: Quad<T>, seat: Seat, value: T): Quad<T> =>
  mapSeats((s) => (s === seat ? value : quad[s]));

export const seatOf = (seats: Quad<PlayerId>, playerId: PlayerId): Seat | null =>
  SEATS.find((seat) => seats[seat] === playerId) ?? null;

export const sumSeats = (quad: Quad<number>): number => quad[0] + quad[1] + quad[2] + quad[3];
