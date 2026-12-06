import { describe, expect, it } from "vitest";
import { FULL_DECK } from "./cards";
import { advance, apply, createMatch } from "./match";
import { seededRng } from "./rng";
import { scoreHand } from "./scoring";
import { nextSeat } from "./seats";
import {
  act,
  bidAll,
  cardNotInHand,
  expectError,
  newMatch,
  PLAYERS,
  playerAt,
  playTrick,
} from "./test-utils";
import type { MatchState, Seat } from "./types";

const sorted = (cards: readonly number[]) => [...cards].sort((a, b) => a - b);

/** Plays the remaining tricks of a hand, advancing between them, and stops at handComplete. */
function finishHand(state: MatchState, rng = seededRng(99)): MatchState {
  let next = state;
  while (next.phase !== "handComplete") {
    next = next.phase === "trickComplete" ? advance(next, rng) : playTrick(next);
  }
  return next;
}

describe("createMatch", () => {
  it("deals 8 sorted cards to each seat from one shuffled deck", () => {
    const state = newMatch();
    for (const hand of state.hands) {
      expect(hand).toHaveLength(8);
      expect(hand).toEqual(sorted(hand));
    }
    expect(sorted(state.hands.flat())).toEqual(FULL_DECK);
  });

  it("seats players in the given order and starts hand 1 in bidding", () => {
    const state = newMatch({ handsPerMatch: 3 });
    expect(state.seats).toEqual(PLAYERS);
    expect(state.handNumber).toBe(1);
    expect(state.config).toEqual({ handsPerMatch: 3 });
    expect(state.phase).toBe("bidding");
    expect(state.bids).toEqual([null, null, null, null]);
    expect(state.scores).toEqual([0, 0, 0, 0]);
    expect(state.history).toEqual([]);
  });

  it("picks the dealer with the rng; the seat after the dealer bids and leads first", () => {
    const dealers = new Set<Seat>();
    for (let seed = 0; seed < 50; seed += 1) {
      const state = newMatch({ seed });
      dealers.add(state.dealer);
      expect(state.turn).toBe(nextSeat(state.dealer));
      expect(state.trick).toEqual({ leader: nextSeat(state.dealer), plays: [] });
    }
    expect(dealers.size).toBe(4);
  });

  it("is deterministic for a given rng seed", () => {
    expect(newMatch({ seed: 5 })).toEqual(newMatch({ seed: 5 }));
  });

  it.each([
    [["a", "b", "c"], 1, /exactly 4 players/],
    [["a", "b", "c", "d", "e"], 1, /exactly 4 players/],
    [["a", "b", "c", "a"], 1, /unique/],
    [PLAYERS, 0, /handsPerMatch/],
    [PLAYERS, 11, /handsPerMatch/],
    [PLAYERS, 1.5, /handsPerMatch/],
  ])("rejects players %j with handsPerMatch %s", (players, handsPerMatch, message) => {
    expect(() => createMatch(players, { handsPerMatch }, seededRng(1))).toThrow(message);
  });
});

describe("apply", () => {
  it("rejects players who are not in the match", () => {
    const state = newMatch();
    expect(expectError(apply(state, "mallory", { type: "bid", value: 3 }))).toBe("NOT_IN_MATCH");
  });

  it("never modifies the state it is given", () => {
    const state = newMatch();
    const snapshot = structuredClone(state);
    act(state, { type: "bid", value: 3 });
    apply(state, playerAt(state, nextSeat(state.turn)), { type: "bid", value: 3 });
    expect(state).toEqual(snapshot);
  });

  describe("bidding", () => {
    it("takes one bid per seat, clockwise from the seat after the dealer", () => {
      let state = newMatch();
      const first = state.turn;
      const order: Seat[] = [];
      for (let i = 0; i < 3; i += 1) {
        order.push(state.turn);
        state = act(state, { type: "bid", value: i + 2 });
        expect(state.phase).toBe("bidding");
      }
      expect(order).toEqual([first, nextSeat(first), nextSeat(nextSeat(first))]);
      expect(state.bids[first]).toBe(2);
      expect(state.bids[nextSeat(first)]).toBe(3);
    });

    it("moves to playing after the 4th bid, with the seat after the dealer leading", () => {
      const state = bidAll(newMatch(), (seat) => seat + 1);
      expect(state.phase).toBe("playing");
      expect(state.bids).toEqual([1, 2, 3, 4]);
      expect(state.turn).toBe(nextSeat(state.dealer));
    });

    it("rejects a bid out of turn", () => {
      const state = newMatch();
      const someoneElse = playerAt(state, nextSeat(state.turn));
      expect(expectError(apply(state, someoneElse, { type: "bid", value: 2 }))).toBe(
        "NOT_YOUR_TURN",
      );
    });

    it.each([0, 9, -1, 2.5, Number.NaN])("rejects bid %s", (value) => {
      const state = newMatch();
      expect(expectError(apply(state, playerAt(state, state.turn), { type: "bid", value }))).toBe(
        "INVALID_BID",
      );
    });

    it("rejects playing a card during bidding", () => {
      const state = newMatch();
      const card = state.hands[state.turn][0] as number;
      expect(expectError(apply(state, playerAt(state, state.turn), { type: "play", card }))).toBe(
        "WRONG_PHASE",
      );
    });

    it("rejects bidding after bidding is over", () => {
      const state = bidAll(newMatch());
      expect(
        expectError(apply(state, playerAt(state, state.turn), { type: "bid", value: 1 })),
      ).toBe("WRONG_PHASE");
    });
  });

  describe("playing", () => {
    it("plays clockwise from the leader, moving the card from hand to table", () => {
      let state = bidAll(newMatch());
      const leader = state.turn;
      const card = state.hands[leader][3] as number;

      state = act(state, { type: "play", card });

      expect(state.hands[leader]).toHaveLength(7);
      expect(state.hands[leader]).not.toContain(card);
      expect(state.trick).toEqual({ leader, plays: [{ seat: leader, card }] });
      expect(state.playedThisHand).toEqual([card]);
      expect(state.turn).toBe(nextSeat(leader));
    });

    it("rejects a play out of turn", () => {
      const state = bidAll(newMatch());
      const other = nextSeat(state.turn);
      const card = state.hands[other][0] as number;
      expect(expectError(apply(state, playerAt(state, other), { type: "play", card }))).toBe(
        "NOT_YOUR_TURN",
      );
    });

    it.each([
      ["another player's card", (s: MatchState) => cardNotInHand(s, s.turn)],
      ["a card below the deck", () => 0],
      ["a card above the deck", () => 33],
      ["a fractional card", () => 1.5],
    ])("rejects %s", (_, pick) => {
      const state = bidAll(newMatch());
      expect(
        expectError(apply(state, playerAt(state, state.turn), { type: "play", card: pick(state) })),
      ).toBe("CARD_NOT_IN_HAND");
    });

    it("rejects playing a card that was already played this hand", () => {
      let state = bidAll(newMatch());
      const leader = state.turn;
      const card = state.hands[leader][0] as number;
      state = act(state, { type: "play", card });
      state = playTrick(state); // finishes the trick
      state = advance(state, seededRng(1));
      expect(state.trick.plays).toEqual([]);
      expect(expectError(apply(state, playerAt(state, state.turn), { type: "play", card }))).toBe(
        "CARD_NOT_IN_HAND",
      );
    });

    it("completes the trick on the 4th card: highest card wins and will lead next", () => {
      const state = playTrick(bidAll(newMatch()), (hand) => hand[hand.length - 1] as number);

      const best = state.trick.plays.reduce((a, b) => (b.card > a.card ? b : a));
      expect(state.phase).toBe("trickComplete");
      expect(state.trick.plays).toHaveLength(4);
      expect(state.lastTrickWinner).toBe(best.seat);
      expect(state.turn).toBe(best.seat);
      expect(state.tricksWon[best.seat]).toBe(1);
      expect(state.tricksWon.reduce((a, b) => a + b)).toBe(1);
    });

    it("rejects plays while a completed trick is on the table", () => {
      const state = playTrick(bidAll(newMatch()));
      const card = state.hands[state.turn][0] as number;
      expect(expectError(apply(state, playerAt(state, state.turn), { type: "play", card }))).toBe(
        "WRONG_PHASE",
      );
    });
  });
});

describe("advance", () => {
  it("starts the next trick, led by the previous trick's winner", () => {
    const completed = playTrick(bidAll(newMatch()));
    const state = advance(completed, seededRng(1));
    expect(state.phase).toBe("playing");
    expect(state.trick).toEqual({ leader: completed.lastTrickWinner, plays: [] });
    expect(state.turn).toBe(completed.lastTrickWinner);
  });

  it("scores the hand after the 8th trick", () => {
    const bids = [1, 2, 3, 4];
    const state = finishHand(bidAll(newMatch(), (seat) => bids[seat] as number));
    const expectedPoints = state.tricksWon.map((won, seat) => scoreHand(bids[seat] as number, won));

    expect(state.phase).toBe("handComplete");
    expect(state.hands.every((hand) => hand.length === 0)).toBe(true);
    expect(state.playedThisHand).toHaveLength(32);
    expect(state.tricksWon.reduce((a, b) => a + b)).toBe(8);
    expect(state.scores).toEqual(expectedPoints);
    expect(state.history).toEqual([
      {
        handNumber: 1,
        dealer: state.dealer,
        bids,
        tricksWon: state.tricksWon,
        points: expectedPoints,
      },
    ]);
  });

  it("deals the next hand with the dealer moved clockwise and scores carried over", () => {
    const finished = finishHand(bidAll(newMatch({ handsPerMatch: 2 })));
    const state = advance(finished, seededRng(2));

    expect(state.phase).toBe("bidding");
    expect(state.handNumber).toBe(2);
    expect(state.dealer).toBe(nextSeat(finished.dealer));
    expect(state.turn).toBe(nextSeat(state.dealer));
    expect(state.bids).toEqual([null, null, null, null]);
    expect(state.tricksWon).toEqual([0, 0, 0, 0]);
    expect(state.playedThisHand).toEqual([]);
    expect(state.lastTrickWinner).toBeNull();
    expect(sorted(state.hands.flat())).toEqual(FULL_DECK);
    expect(state.scores).toEqual(finished.scores);
    expect(state.history).toEqual(finished.history);
  });

  it("ends the match after the last hand", () => {
    const finished = finishHand(bidAll(newMatch({ handsPerMatch: 1 })));
    const state = advance(finished, seededRng(1));
    expect(state.phase).toBe("matchComplete");
    expect(state.scores).toEqual(finished.scores);
  });

  it.each(["bidding", "playing", "matchComplete"] as const)("throws in %s", (phase) => {
    const state = { ...newMatch(), phase };
    expect(() => advance(state, seededRng(1))).toThrow(/not valid in phase/);
  });

  it("throws if a hand somehow ends without every bid", () => {
    const played = playTrick(bidAll(newMatch()));
    const broken = {
      ...played,
      bids: [null, 1, 1, 1] as const,
      tricksWon: [2, 2, 2, 2] as const,
    };
    expect(() => advance(broken, seededRng(1))).toThrow(/without a bid/);
  });
});
