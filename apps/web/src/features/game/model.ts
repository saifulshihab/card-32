// What the game table shows, derived from the server's view. Pure, so it can be tested
// without rendering.
import { type MatchView, type Seat, TRICKS_PER_HAND } from "@card-32/engine";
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
  readonly isTurn: boolean;
  readonly bid: number | null;
  readonly tricksWon: number;
  readonly score: number;
  readonly cardCount: number;
}

/** Whether the game is waiting on a player's action (as opposed to a server pause). */
export const awaitingPlayer = (match: MatchView) =>
  match.phase === "bidding" || match.phase === "playing";

export function seatInfos(room: RoomView, match: MatchView): SeatInfo[] {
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
      isTurn: awaitingPlayer(match) && s.seat === match.turn,
      bid: s.bid,
      tricksWon: s.tricksWon,
      score: s.score,
      cardCount: s.cardCount,
    };
  });
}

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

/** One line telling the viewer what is happening and whether it's on them. */
export function statusLine(match: MatchView, seats: readonly SeatInfo[]): string {
  const turn = seats.find((s) => s.seat === match.turn);
  const name = turn?.nickname ?? "the next player";
  const away =
    turn && !turn.connected ? ` ${name} lost connection; waiting for them to come back.` : "";

  switch (match.phase) {
    case "bidding":
      return turn?.isYou ? "Your bid." : `Waiting for ${name} to bid.${away}`;
    case "playing":
      return turn?.isYou
        ? "Your turn. Drag a card to the table, or tap it twice."
        : `${name} is playing.${away}`;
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

export const formatPoints = (points: number) =>
  points > 0 ? `+${points}` : points < 0 ? `−${-points}` : "0";
