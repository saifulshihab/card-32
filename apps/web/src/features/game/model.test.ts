import type { Seat } from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { describe, expect, it } from "vitest";
import { nameColour, tablePosition } from "../../lib/seats";
import { act, bidAll, newMatch, roomView, turnPlayer } from "../../test/fixtures";
import { currentTrickNumber, formatPoints, isMyTurn, seatInfos, statusLine } from "./model";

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

  it("names the trick winner, and the viewer as 'You'", () => {
    let match = bidAll(newMatch());
    for (let i = 0; i < 4; i += 1)
      match = act(match, { type: "play", card: match.hands[match.turn][0] as number });
    const winner = match.seats[match.lastTrickWinner as Seat];
    const room = roomView(winner, { match });
    expect(statusLine(matchOf(room), seatInfos(room, matchOf(room)))).toBe("You take the trick.");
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
  });
});
