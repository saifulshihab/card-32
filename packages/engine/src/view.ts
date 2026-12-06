import { standings } from "./scoring";
import { SEATS, seatOf } from "./seats";
import type { MatchState, MatchView, PlayerId } from "./types";

/**
 * The part of the match one player may see. This is the only way match data should
 * leave the server: it contains the player's own hand and only card counts for others.
 * Returns fresh arrays, so the view can be modified or serialized without touching state.
 */
export function viewFor(state: MatchState, playerId: PlayerId): MatchView {
  const seat = seatOf(state.seats, playerId);
  if (seat === null) throw new Error(`Player ${playerId} is not in this match`);

  return {
    phase: state.phase,
    handNumber: state.handNumber,
    handsPerMatch: state.config.handsPerMatch,
    dealer: state.dealer,
    turn: state.turn,
    you: { seat, hand: [...state.hands[seat]] },
    seats: SEATS.map((s) => ({
      seat: s,
      playerId: state.seats[s],
      cardCount: state.hands[s].length,
      bid: state.bids[s],
      tricksWon: state.tricksWon[s],
      score: state.scores[s],
    })),
    trick: { leader: state.trick.leader, plays: state.trick.plays.map((p) => ({ ...p })) },
    lastTrickWinner: state.lastTrickWinner,
    playedThisHand: [...state.playedThisHand],
    lastHand: state.history.at(-1) ?? null,
    standings: state.phase === "matchComplete" ? standings(state) : null,
  };
}
