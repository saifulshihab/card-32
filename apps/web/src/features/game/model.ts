// What the game table shows, derived from the server's view. Pure, so it can be tested
// without rendering.
import {
  DECK_SIZE,
  type MatchView,
  nextSeat,
  POINTS_PER_BID_TRICK,
  type Seat,
  TRICKS_PER_HAND,
} from "@card-32/engine";
import type { RoomView } from "@card-32/protocol";
import { type TablePosition, tablePosition } from "../../lib/seats";

export interface SeatInfo {
  readonly seat: Seat;
  readonly playerId: string;
  readonly nickname: string;
  readonly position: TablePosition;
  readonly connected: boolean;
  readonly isYou: boolean;
  readonly isHost: boolean;
  readonly isDealer: boolean;
  /** Played the first card of the trick in progress. */
  readonly isLeader: boolean;
  readonly isTurn: boolean;
  readonly bid: number | null;
  readonly tricksWon: number;
  readonly score: number;
  readonly cardCount: number;
}

/** Whether the game is waiting on a player's action (as opposed to a server pause). */
const awaitingPlayer = (match: MatchView) => match.phase === "bidding" || match.phase === "playing";

export function seatInfos(room: RoomView, match: MatchView): SeatInfo[] {
  const leading = match.phase === "playing" && match.trick.plays.length > 0;
  return match.seats.map((s) => {
    const member = room.members.find((m) => m.playerId === s.playerId);
    return {
      seat: s.seat,
      playerId: s.playerId,
      nickname: member?.nickname ?? "Player left",
      position: tablePosition(s.seat, match.you.seat),
      connected: member?.connected ?? false,
      isYou: s.seat === match.you.seat,
      isHost: s.playerId === room.hostId,
      isDealer: s.seat === match.dealer,
      isLeader: leading && s.seat === match.trick.leader,
      isTurn: awaitingPlayer(match) && s.seat === match.turn,
      bid: s.bid,
      tricksWon: s.tricksWon,
      score: s.score,
      cardCount: s.cardCount,
    };
  });
}

/** A player's colour at the table, by where they sit. You are always mint. */
export const seatColour: Record<TablePosition, string> = {
  bottom: "bg-accent",
  left: "bg-sky",
  top: "bg-gold",
  right: "bg-lavender",
};

export const displayName = (s: Pick<SeatInfo, "isYou" | "nickname">) =>
  s.isYou ? "You" : s.nickname;

export const isMyTurn = (match: MatchView, phase: "bidding" | "playing") =>
  match.phase === phase && match.turn === match.you.seat;

/** Tricks finished this hand (a completed trick still on the table counts). */
export const tricksPlayed = (match: MatchView) =>
  match.seats.reduce((sum, s) => sum + s.tricksWon, 0);

/** The trick being played or shown, 1-based. */
export function currentTrickNumber(match: MatchView): number {
  const done = tricksPlayed(match);
  return match.phase === "trickComplete" ? done : Math.min(done + 1, TRICKS_PER_HAND);
}

/** What you still need, in the words of the status line. */
function bidProgress(bid: number | null, won: number): string {
  if (bid === null) return "";
  if (won >= bid) return ` You've made your bid of ${bid}: each extra trick scores 1.`;
  const left = bid - won;
  return ` You have ${won} of the ${bid} ${bid === 1 ? "trick" : "tricks"} you bid: ${left} more to make it.`;
}

/** One line telling the viewer what is happening and whether it's on them. */
export function statusLine(match: MatchView, seats: readonly SeatInfo[]): string {
  const turn = seats.find((s) => s.seat === match.turn);
  const name = turn?.nickname ?? "the next player";
  const away =
    turn && !turn.connected ? ` ${name} lost connection; waiting for them to come back.` : "";

  switch (match.phase) {
    case "bidding":
      return turn?.isYou ? "Your bid." : `Waiting for ${name} to bid.${away}`;
    case "playing": {
      if (!turn?.isYou) return `${name} is playing.${away}`;
      return `Your turn.${bidProgress(turn.bid, turn.tricksWon)}`;
    }
    case "trickComplete": {
      const winner = seats.find((s) => s.seat === match.lastTrickWinner);
      return winner?.isYou
        ? "You take the trick."
        : `${winner?.nickname ?? "Someone"} takes the trick.`;
    }
    case "handComplete":
      return match.handNumber === match.handsPerMatch
        ? "That was the last hand. Final standings next."
        : `Hand ${match.handNumber} is over. The next hand is being dealt.`;
    case "matchComplete":
      return "The match is over.";
  }
}

/** Sum of the bids made so far this hand. */
export const bidTotal = (match: MatchView) => match.seats.reduce((sum, s) => sum + (s.bid ?? 0), 0);

/** Who bids from now on, in order: "You bid next, then bob, then carol." */
export function biddingOrder(match: MatchView, seats: readonly SeatInfo[]): string {
  const waiting: SeatInfo[] = [];
  let seat = match.turn;
  for (let i = 0; i < seats.length; i += 1) {
    const info = seats.find((s) => s.seat === seat);
    if (info && info.bid === null) waiting.push(info);
    seat = nextSeat(seat);
  }
  const [first, ...rest] = waiting;
  if (!first) return "";
  const then = rest.map((s) => `, then ${s.isYou ? "you" : s.nickname}`).join("");
  return `${first.isYou ? "You bid" : `${first.nickname} bids`} next${then}.`;
}

/** The bids made so far, in the order they were made: "bob bid 1, dave bid 2." */
export function bidsSoFar(match: MatchView, seats: readonly SeatInfo[]): string {
  const made: string[] = [];
  let seat = nextSeat(match.dealer);
  for (let i = 0; i < seats.length; i += 1) {
    const info = seats.find((s) => s.seat === seat);
    if (info && info.bid !== null)
      made.push(`${info.isYou ? "You" : info.nickname} bid ${info.bid}`);
    seat = nextSeat(seat);
  }
  return made.length === 0 ? "" : `${made.join(", ")}.`;
}

/** The eight strongest cards in the deck (25 to 32): your likeliest trick winners. */
export const isTopCard = (card: number) => card > DECK_SIZE - TRICKS_PER_HAND;

/** Points for making a bid: the most likely number a player wants to see while bidding. */
export const pointsForBid = (bid: number) => bid * POINTS_PER_BID_TRICK;

/** How a bid went, in a few words: "Made", "Made +1", "Missed by 2". */
export function bidResult(bid: number, won: number): { made: boolean; label: string } {
  if (won < bid) return { made: false, label: `Missed by ${bid - won}` };
  return { made: true, label: won === bid ? "Made" : `Made +${won - bid}` };
}

export const formatPoints = (points: number) =>
  points > 0 ? `+${points}` : points < 0 ? `−${-points}` : "0";

/** A signed score for display, with a real minus sign. */
export const formatScore = (score: number) => (score < 0 ? `−${-score}` : `${score}`);
