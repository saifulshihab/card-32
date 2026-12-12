// Property tests for the invariants in docs/ARCHITECTURE.md §5.
// Each run plays a whole match with random legal moves and checks every state along the way.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FULL_DECK } from "./cards";
import { CARDS_PER_SEAT, SEAT_COUNT } from "./constants";
import { advance, apply, createMatch } from "./match";
import { seededRng } from "./rng";
import { nextSeat, SEATS, sumSeats } from "./seats";
import { PLAYERS } from "./test-utils";
import type { Action, Card, MatchState, Rng } from "./types";
import { viewFor } from "./view";

const sorted = (cards: readonly number[]) => [...cards].sort((a, b) => a - b);

function checkInvariants(state: MatchState): void {
  // 1. The 32 cards are conserved: everything is either in a hand or played this hand.
  expect(sorted([...state.hands.flat(), ...state.playedThisHand])).toEqual(FULL_DECK);

  // 2. Hand sizes match trick progress.
  const tricksPlayed = sumSeats(state.tricksWon) - (state.phase === "trickComplete" ? 1 : 0);
  const handOver = state.phase === "handComplete" || state.phase === "matchComplete";
  const expectedSizes = SEATS.map((seat) => {
    if (handOver) return 0;
    const playedInTrick = state.trick.plays.some((p) => p.seat === seat);
    return CARDS_PER_SEAT - tricksPlayed - (playedInTrick ? 1 : 0);
  });
  expect(state.hands.map((hand) => hand.length)).toEqual(expectedSizes);

  // 3. No player's view reveals a card still in someone else's hand, or a card played
  //    face down into the trick in progress (not even the viewer's own).
  const faceDown = state.phase === "playing" ? state.trick.plays.map((p) => p.card) : [];
  const leaks: string[] = [];
  for (const seat of SEATS) {
    const view = viewFor(state, state.seats[seat]);
    if (view.you.hand.join() !== state.hands[seat].join()) leaks.push(`seat ${seat}: wrong hand`);
    const visible = new Set<Card>([
      ...view.you.hand,
      ...view.playedThisHand,
      ...view.trick.plays.flatMap((p) => (p.card === null ? [] : [p.card])),
    ]);
    for (const other of SEATS) {
      if (other === seat) continue;
      for (const card of state.hands[other]) {
        if (visible.has(card)) leaks.push(`seat ${seat} sees seat ${other}'s card ${card}`);
      }
    }
    for (const card of faceDown) {
      if (visible.has(card)) leaks.push(`seat ${seat} sees face-down card ${card}`);
    }
    if (view.trick.plays.length !== state.trick.plays.length) {
      leaks.push(`seat ${seat}: wrong number of plays on the table`);
    }
  }
  expect(leaks).toEqual([]);

  // 4. Cumulative scores always equal the sum of completed hands.
  expect(state.scores).toEqual(
    SEATS.map((seat) => state.history.reduce((sum, h) => sum + h.points[seat], 0)),
  );
}

function randomLegalAction(state: MatchState, rng: Rng): Action {
  if (state.phase === "bidding") return { type: "bid", value: 1 + rng(8) };
  const hand = state.hands[state.turn];
  return { type: "play", card: hand[rng(hand.length)] as Card };
}

/** An action from a player whose turn it isn't must be rejected and change nothing. */
function checkOutOfTurnRejected(state: MatchState, rng: Rng): void {
  const offset = 1 + rng(SEAT_COUNT - 1);
  let other = state.turn;
  for (let i = 0; i < offset; i += 1) other = nextSeat(other);
  const action: Action =
    state.phase === "bidding"
      ? { type: "bid", value: 1 + rng(8) }
      : { type: "play", card: (state.hands[other][0] ?? 1) as Card };
  const result = apply(state, state.seats[other], action);
  expect(result).toEqual({ ok: false, error: "NOT_YOUR_TURN" });
}

function playMatch(dealSeed: number, choiceSeed: number, handsPerMatch: number): MatchState {
  const dealRng = seededRng(dealSeed);
  const choiceRng = seededRng(choiceSeed);
  let state = createMatch(PLAYERS, { handsPerMatch }, dealRng);
  let steps = 0;

  while (state.phase !== "matchComplete") {
    checkInvariants(state);
    if (state.phase === "bidding" || state.phase === "playing") {
      checkOutOfTurnRejected(state, choiceRng);
      const result = apply(state, state.seats[state.turn], randomLegalAction(state, choiceRng));
      if (!result.ok) throw new Error(`Legal action rejected: ${result.error}`);
      state = result.state;
    } else {
      state = advance(state, dealRng);
    }
    steps += 1;
    if (steps > 10_000) throw new Error("Match did not terminate");
  }

  checkInvariants(state);
  return state;
}

describe("engine properties", { timeout: 60_000 }, () => {
  it("random legal matches keep every invariant and always finish", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer(),
        fc.integer({ min: 1, max: 3 }),
        (dealSeed, choiceSeed, handsPerMatch) => {
          const final = playMatch(dealSeed, choiceSeed, handsPerMatch);
          expect(final.phase).toBe("matchComplete");
          expect(final.history).toHaveLength(handsPerMatch);
          expect(final.history.map((h) => h.handNumber)).toEqual(
            Array.from({ length: handsPerMatch }, (_, i) => i + 1),
          );
          for (const hand of final.history) expect(sumSeats(hand.tricksWon)).toBe(CARDS_PER_SEAT);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("the dealer rotates clockwise every hand", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (dealSeed, choiceSeed) => {
        const final = playMatch(dealSeed, choiceSeed, 5);
        final.history.forEach((hand, i) => {
          if (i > 0) expect(hand.dealer).toBe(nextSeat(final.history[i - 1]?.dealer ?? 0));
        });
      }),
      { numRuns: 50 },
    );
  });
});
