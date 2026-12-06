import { describe, expect, it } from "vitest";
import { deal, FULL_DECK, isCard, trickWinner } from "./cards";
import { seededRng, shuffle } from "./rng";

describe("seededRng", () => {
  it("produces the same sequence for the same seed", () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const draws = (rng: (n: number) => number) => Array.from({ length: 20 }, () => rng(1000));
    expect(draws(a)).toEqual(draws(b));
  });

  it("stays within [0, maxExclusive)", () => {
    const rng = seededRng(7);
    for (let i = 0; i < 1000; i += 1) {
      const value = rng(5);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(5);
    }
  });
});

describe("shuffle", () => {
  it("returns a permutation and leaves the input untouched", () => {
    const input = [...FULL_DECK];
    const result = shuffle(input, seededRng(3));
    expect(input).toEqual(FULL_DECK);
    expect([...result].sort((a, b) => a - b)).toEqual(FULL_DECK);
    expect(result).not.toEqual(FULL_DECK);
  });
});

describe("deal", () => {
  it("gives each seat 8 sorted cards that together form the whole deck", () => {
    const hands = deal(seededRng(9));
    expect(hands).toHaveLength(4);
    for (const hand of hands) {
      expect(hand).toHaveLength(8);
      expect(hand).toEqual([...hand].sort((a, b) => a - b));
    }
    expect(hands.flat().sort((a, b) => a - b)).toEqual(FULL_DECK);
  });
});

describe("isCard", () => {
  it.each([1, 16, 32])("accepts %s", (value) => expect(isCard(value)).toBe(true));
  it.each([0, 33, -1, 1.5, Number.NaN, "5", null])("rejects %s", (value) =>
    expect(isCard(value)).toBe(false),
  );
});

describe("trickWinner", () => {
  it("is the seat that played the highest card, regardless of order", () => {
    expect(
      trickWinner([
        { seat: 2, card: 5 },
        { seat: 3, card: 31 },
        { seat: 0, card: 30 },
        { seat: 1, card: 1 },
      ]),
    ).toBe(3);
    expect(
      trickWinner([
        { seat: 1, card: 32 },
        { seat: 2, card: 2 },
        { seat: 3, card: 3 },
        { seat: 0, card: 4 },
      ]),
    ).toBe(1);
  });
});
