// Helpers shared by the engine's tests. Not exported from the package.
import { apply, createMatch } from "./match";
import { seededRng } from "./rng";
import type { Action, ApplyResult, Card, MatchState, PlayerId, Seat } from "./types";

export const PLAYERS = ["alice", "bob", "carol", "dave"] as const;

export function newMatch(options: { seed?: number; handsPerMatch?: number } = {}): MatchState {
  const { seed = 1, handsPerMatch = 1 } = options;
  return createMatch(PLAYERS, { handsPerMatch }, seededRng(seed));
}

export const playerAt = (state: MatchState, seat: Seat): PlayerId => state.seats[seat];

export function unwrap(result: ApplyResult): MatchState {
  if (!result.ok) throw new Error(`Unexpected engine error: ${result.error}`);
  return result.state;
}

export function expectError(result: ApplyResult): string {
  if (result.ok) throw new Error("Expected an engine error, got a new state");
  return result.error;
}

/** Applies an action as whoever's turn it is. */
export const act = (state: MatchState, action: Action): MatchState =>
  unwrap(apply(state, playerAt(state, state.turn), action));

/** All four players bid, in turn order. `bidFor` defaults to 1 for everyone. */
export function bidAll(state: MatchState, bidFor: (seat: Seat) => number = () => 1): MatchState {
  let next = state;
  for (let i = 0; i < 4; i += 1) next = act(next, { type: "bid", value: bidFor(next.turn) });
  return next;
}

/**
 * Plays in turn order until the current trick is complete.
 * `choose` picks from the current player's hand (default: lowest).
 */
export function playTrick(
  state: MatchState,
  choose: (hand: readonly Card[], seat: Seat) => Card = (hand) => hand[0] as Card,
): MatchState {
  let next = state;
  do {
    next = act(next, { type: "play", card: choose(next.hands[next.turn], next.turn) });
  } while (next.phase === "playing");
  return next;
}

/** A card that is not in `seat`'s hand. */
export function cardNotInHand(state: MatchState, seat: Seat): Card {
  const card = state.hands[((seat + 1) % 4) as Seat][0];
  if (card === undefined) throw new Error("No card available");
  return card;
}
