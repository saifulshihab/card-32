import { describe, expect, it } from "vitest";
import { scoreHand, standings } from "./scoring";
import { newMatch } from "./test-utils";

describe("scoreHand", () => {
  it.each([
    // [bid, tricksWon, points]
    [3, 5, 32],
    [4, 2, -40],
    [1, 1, 10],
    [8, 8, 80],
    [1, 0, -10],
    [2, 8, 26],
    [8, 7, -80],
  ])("bid %i, won %i → %i", (bid, tricksWon, points) => {
    expect(scoreHand(bid, tricksWon)).toBe(points);
  });

  it("follows the formula for every bid and trick count", () => {
    for (let bid = 1; bid <= 8; bid += 1) {
      for (let won = 0; won <= 8; won += 1) {
        const expected = won >= bid ? 10 * bid + (won - bid) : -10 * bid;
        expect(scoreHand(bid, won)).toBe(expected);
      }
    }
  });
});

describe("standings", () => {
  it("orders by score with shared ranks for ties", () => {
    const state = { ...newMatch(), scores: [30, 50, 30, -10] as const };
    expect(standings(state)).toEqual([
      { seat: 1, playerId: "bob", score: 50, rank: 1 },
      { seat: 0, playerId: "alice", score: 30, rank: 2 },
      { seat: 2, playerId: "carol", score: 30, rank: 2 },
      { seat: 3, playerId: "dave", score: -10, rank: 4 },
    ]);
  });
});
