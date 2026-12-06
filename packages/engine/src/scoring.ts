import { POINTS_PER_BID_TRICK } from "./constants";
import { SEATS } from "./seats";
import type { MatchState, Standing } from "./types";

/**
 * Points for one player in one hand.
 * Made (tricks ≥ bid): +10·bid, plus 1 for each extra trick.
 * Missed (tricks < bid): −10·bid.
 */
export function scoreHand(bid: number, tricksWon: number): number {
  return tricksWon >= bid
    ? POINTS_PER_BID_TRICK * bid + (tricksWon - bid)
    : -POINTS_PER_BID_TRICK * bid;
}

/** Players ordered by cumulative score, highest first, with competition ranking. */
export function standings(state: MatchState): Standing[] {
  const rows = SEATS.map((seat) => ({
    seat,
    playerId: state.seats[seat],
    score: state.scores[seat],
  }));
  return rows
    .map((row) => ({ ...row, rank: 1 + rows.filter((other) => other.score > row.score).length }))
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}
