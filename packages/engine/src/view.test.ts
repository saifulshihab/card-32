import { describe, expect, it } from "vitest";
import { advance } from "./match";
import { seededRng } from "./rng";
import { SEATS } from "./seats";
import { act, bidAll, newMatch, PLAYERS, playerAt, playTrick } from "./test-utils";
import { viewFor } from "./view";

describe("viewFor", () => {
  it("shows a player their own hand and only card counts for everyone else", () => {
    const state = newMatch();
    for (const seat of SEATS) {
      const view = viewFor(state, playerAt(state, seat));
      expect(view.you).toEqual({ seat, hand: state.hands[seat] });
      expect(view.seats.map((s) => s.cardCount)).toEqual([8, 8, 8, 8]);
      expect(view).not.toHaveProperty("hands");

      const serialized = JSON.stringify(view);
      for (const other of SEATS) {
        if (other === seat) continue;
        expect(serialized).not.toContain(JSON.stringify(state.hands[other]));
      }
    }
  });

  it("shows bids, tricks and scores for every seat", () => {
    let state = act(newMatch(), { type: "bid", value: 5 });
    const bidder = state.dealer === 3 ? 0 : state.dealer + 1;
    const view = viewFor(state, PLAYERS[0]);
    expect(view.seats.find((s) => s.seat === bidder)?.bid).toBe(5);
    expect(view.seats.filter((s) => s.bid === null)).toHaveLength(3);

    state = playTrick(bidAll(newMatch()));
    const winner = state.lastTrickWinner;
    expect(viewFor(state, PLAYERS[1]).seats.find((s) => s.seat === winner)?.tricksWon).toBe(1);
    expect(viewFor(state, PLAYERS[1]).lastTrickWinner).toBe(winner);
  });

  it("keeps cards face down while the trick is in progress, for everyone", () => {
    let state = bidAll(newMatch());
    const firstTrick = playTrick(state);
    state = advance(firstTrick, seededRng(1));
    // Two cards into the second trick.
    state = act(state, { type: "play", card: state.hands[state.turn][0] as number });
    const player = playerAt(state, state.turn);
    state = act(state, { type: "play", card: state.hands[state.turn][0] as number });

    for (const viewer of [player, ...PLAYERS]) {
      const view = viewFor(state, viewer);
      expect(view.trick.plays).toEqual(
        state.trick.plays.map((p) => ({ seat: p.seat, card: null })),
      );
      // Only the completed first trick counts as played.
      expect(view.playedThisHand).toEqual(firstTrick.playedThisHand);
      for (const play of state.trick.plays) {
        expect(JSON.stringify(view)).not.toMatch(
          new RegExp(`"playedThisHand":\\[[^\\]]*\\b${play.card}\\b`),
        );
      }
    }
  });

  it("reveals all four cards once the trick is complete", () => {
    const state = playTrick(bidAll(newMatch()));
    const view = viewFor(state, PLAYERS[2]);
    expect(view.trick).toEqual(state.trick);
    expect(view.playedThisHand).toEqual(state.playedThisHand);
  });

  it("includes standings only once the match is complete", () => {
    let state = bidAll(newMatch());
    expect(viewFor(state, PLAYERS[0]).standings).toBeNull();

    const rng = seededRng(4);
    while (state.phase !== "matchComplete") {
      state = state.phase === "playing" ? playTrick(state) : advance(state, rng);
    }
    const view = viewFor(state, PLAYERS[0]);
    expect(view.standings).toHaveLength(4);
    expect(view.lastHand).toEqual(state.history[0]);
    expect(view.history).toEqual(state.history);
  });

  it("returns copies, so changing a view cannot change the state", () => {
    const state = playTrick(bidAll(newMatch()), (hand) => hand[0] as number);
    const view = viewFor(state, PLAYERS[0]);
    (view.you.hand as number[]).push(99);
    (view.playedThisHand as number[]).push(99);
    (view.trick.plays as { seat: number; card: number }[]).push({ seat: 0, card: 99 });
    expect(state.hands[view.you.seat]).not.toContain(99);
    expect(state.playedThisHand).not.toContain(99);
    expect(state.trick.plays).toHaveLength(4);
  });

  it("throws for a player who is not in the match", () => {
    expect(() => viewFor(newMatch(), "mallory")).toThrow(/not in this match/);
  });
});
