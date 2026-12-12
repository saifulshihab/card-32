import type { Seat } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { describe, expect, it } from "vitest";
import { nameColour, tablePosition } from "../../lib/seats";
import { act, bidAll, newMatch, roomView, turnPlayer } from "../../test/fixtures";
import {
  biddingOrder,
  bidResult,
  bidsSoFar,
  currentTrickNumber,
  formatPoints,
  formatScore,
  isMyTurn,
  isTopCard,
  seatInfos,
  statusLine,
} from "./model";

/** The match in a room view; fails the test if there is none. */
function matchOf(room: RoomView) {
  if (!room.match) throw new Error("expected a match");
  return room.match;
}

describe("tablePosition", () => {
  it("puts the viewer at the bottom and goes clockwise: left, top, right", () => {
    expect([0, 1, 2, 3].map((seat) => tablePosition(seat as 0, 2))).toEqual([
      "top",
      "right",
      "bottom",
      "left",
    ]);
  });
});

describe("nameColour", () => {
  it("is stable for a player", () => {
    expect(nameColour("p-bob")).toBe(nameColour("p-bob"));
  });
});

describe("seatInfos", () => {
  it("describes every seat from the viewer's point of view", () => {
    const match = newMatch();
    const room = roomView("p-carol", { match, disconnected: ["p-dave"] });
    const seats = seatInfos(room, matchOf(room));

    expect(seats.map((s) => [s.nickname, s.position, s.isYou])).toEqual([
      ["alice", "top", false],
      ["bob", "right", false],
      ["carol", "bottom", true],
      ["dave", "left", false],
    ]);
    expect(seats.find((s) => s.nickname === "alice")?.isHost).toBe(true);
    expect(seats.find((s) => s.nickname === "dave")?.connected).toBe(false);
    expect(seats.filter((s) => s.isTurn)).toHaveLength(1);
    expect(seats.find((s) => s.isTurn)?.seat).toBe(match.turn);
    expect(seats.every((s) => s.cardCount === 8)).toBe(true);
  });
});

describe("statusLine", () => {
  it("tells the bidder it's their bid and everyone else who they're waiting for", () => {
    const match = newMatch();
    const bidder = turnPlayer(match);
    const other = match.seats.find((p) => p !== bidder) as string;
    const mine = roomView(bidder, { match });
    const theirs = roomView(other, { match });
    expect(statusLine(matchOf(mine), seatInfos(mine, matchOf(mine)))).toBe("Your bid.");
    expect(statusLine(matchOf(theirs), seatInfos(theirs, matchOf(theirs)))).toMatch(
      /^Waiting for \w+ to bid\.$/,
    );
  });

  it("says when the player whose turn it is has lost connection", () => {
    const match = bidAll(newMatch());
    const player = turnPlayer(match);
    const viewer = match.seats.find((p) => p !== player) as string;
    const room = roomView(viewer, { match, disconnected: [player] });
    expect(statusLine(matchOf(room), seatInfos(room, matchOf(room)))).toMatch(/lost connection/);
  });

  it("tells you on your turn how many more tricks your bid needs", () => {
    const match = bidAll(newMatch(), 3);
    const room = roomView(turnPlayer(match), { match });
    expect(statusLine(matchOf(room), seatInfos(room, matchOf(room)))).toBe(
      "Your turn. You have 0 of the 3 tricks you bid: 3 more to make it.",
    );
  });

  it("names the trick winner, and the viewer as 'You'", () => {
    let match = bidAll(newMatch());
    for (let i = 0; i < 4; i += 1)
      match = act(match, { type: "play", card: match.hands[match.turn][0] as number });
    const winner = match.seats[match.lastTrickWinner as Seat];
    const room = roomView(winner, { match });
    expect(statusLine(matchOf(room), seatInfos(room, matchOf(room)))).toBe("You take the trick.");
  });
});

describe("bidding", () => {
  it("lists the bids made and who bids next, in turn order", () => {
    // Bidding starts left of the dealer; seat 1 here, so alice (seat 0) bids last.
    let match = newMatch();
    const first = match.turn;
    match = act(match, { type: "bid", value: 2 });
    const room = roomView("p-alice", { match });
    const seats = seatInfos(room, matchOf(room));
    const name = (seat: number) => seats.find((s) => s.seat === seat)?.nickname;

    expect(bidsSoFar(matchOf(room), seats)).toBe(`${name(first)} bid 2.`);
    const rest = [1, 2, 3].map((i) => (first + i) % 4);
    const names = rest.map((seat) => (seat === 0 ? "you" : name(seat)));
    expect(biddingOrder(matchOf(room), seats)).toBe(
      `${names[0] === "you" ? "You bid" : `${names[0]} bids`} next, then ${names[1]}, then ${names[2]}.`,
    );
  });

  it("calls 25 to 32 the top cards", () => {
    expect([24, 25, 32].map(isTopCard)).toEqual([false, true, true]);
  });

  it("describes how a bid went", () => {
    expect(bidResult(3, 3)).toEqual({ made: true, label: "Made" });
    expect(bidResult(3, 4)).toEqual({ made: true, label: "Made +1" });
    expect(bidResult(3, 1)).toEqual({ made: false, label: "Missed by 2" });
  });
});

describe("helpers", () => {
  it("knows whose turn it is and which trick is on", () => {
    let match = bidAll(newMatch());
    const view = matchOf(roomView(turnPlayer(match), { match }));
    expect(isMyTurn(view, "playing")).toBe(true);
    expect(isMyTurn(view, "bidding")).toBe(false);
    expect(currentTrickNumber(view)).toBe(1);

    for (let i = 0; i < 4; i += 1)
      match = act(match, { type: "play", card: match.hands[match.turn][0] as number });
    expect(currentTrickNumber(matchOf(roomView("p-alice", { match })))).toBe(1);
  });

  it("formats points with a real minus sign", () => {
    expect([formatPoints(32), formatPoints(-40), formatPoints(0)]).toEqual(["+32", "−40", "0"]);
    expect([formatScore(73), formatScore(-10)]).toEqual(["73", "−10"]);
  });
});
