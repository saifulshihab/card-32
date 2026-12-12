import { deal, isCard, trickWinner } from "./cards";
import {
  MAX_BID,
  MAX_HANDS_PER_MATCH,
  MIN_BID,
  MIN_HANDS_PER_MATCH,
  SEAT_COUNT,
  TRICKS_PER_HAND,
} from "./constants";
import { scoreHand } from "./scoring";
import { mapSeats, nextSeat, seatOf, setSeat, sumSeats } from "./seats";
import type {
  Action,
  ApplyResult,
  Card,
  EngineError,
  MatchConfig,
  MatchState,
  PlayerId,
  Rng,
  Seat,
} from "./types";

const ok = (state: MatchState): ApplyResult => ({ ok: true, state });
const fail = (error: EngineError): ApplyResult => ({ ok: false, error });

/**
 * Starts a match: picks a random dealer and deals hand 1.
 * `players` are seated in the given order. Throws on invalid input, which is a caller bug.
 */
export function createMatch(
  players: readonly PlayerId[],
  config: MatchConfig,
  rng: Rng,
): MatchState {
  if (players.length !== SEAT_COUNT) {
    throw new RangeError(`A match needs exactly ${SEAT_COUNT} players, got ${players.length}`);
  }
  if (new Set(players).size !== SEAT_COUNT) {
    throw new RangeError("Player IDs in a match must be unique");
  }
  const { handsPerMatch } = config;
  if (
    !Number.isInteger(handsPerMatch) ||
    handsPerMatch < MIN_HANDS_PER_MATCH ||
    handsPerMatch > MAX_HANDS_PER_MATCH
  ) {
    throw new RangeError(
      `handsPerMatch must be an integer ${MIN_HANDS_PER_MATCH}..${MAX_HANDS_PER_MATCH}, got ${handsPerMatch}`,
    );
  }

  const seats = mapSeats((seat) => {
    const playerId = players[seat];
    if (playerId === undefined) throw new RangeError(`Missing player for seat ${seat}`);
    return playerId;
  });
  const dealer = rng(SEAT_COUNT) as Seat;

  return dealHand(
    { config: { handsPerMatch }, seats, handNumber: 1, scores: [0, 0, 0, 0], history: [] },
    dealer,
    rng,
  );
}

type MatchCarryOver = Pick<MatchState, "config" | "seats" | "handNumber" | "scores" | "history">;

function dealHand(carryOver: MatchCarryOver, dealer: Seat, rng: Rng): MatchState {
  const firstSeat = nextSeat(dealer);
  return {
    ...carryOver,
    dealer,
    phase: "bidding",
    turn: firstSeat,
    hands: deal(rng),
    bids: [null, null, null, null],
    trick: { leader: firstSeat, plays: [] },
    lastTrickWinner: null,
    tricksWon: [0, 0, 0, 0],
    playedThisHand: [],
  };
}

/**
 * Applies a player's action. Returns the new state, or an error and no state change.
 * The input state is never modified.
 */
export function apply(state: MatchState, playerId: PlayerId, action: Action): ApplyResult {
  const seat = seatOf(state.seats, playerId);
  if (seat === null) return fail("NOT_IN_MATCH");

  switch (action.type) {
    case "bid":
      return bid(state, seat, action.value);
    case "play":
      return play(state, seat, action.card);
  }
}

function bid(state: MatchState, seat: Seat, value: number): ApplyResult {
  if (state.phase !== "bidding") return fail("WRONG_PHASE");
  if (state.turn !== seat) return fail("NOT_YOUR_TURN");
  if (!Number.isInteger(value) || value < MIN_BID || value > MAX_BID) return fail("INVALID_BID");

  const bids = setSeat(state.bids, seat, value);
  const allBid = bids.every((b) => b !== null);

  return ok({
    ...state,
    bids,
    phase: allBid ? "playing" : "bidding",
    turn: allBid ? state.trick.leader : nextSeat(seat),
  });
}

function play(state: MatchState, seat: Seat, card: Card): ApplyResult {
  if (state.phase !== "playing") return fail("WRONG_PHASE");
  if (state.turn !== seat) return fail("NOT_YOUR_TURN");
  const hand = state.hands[seat];
  if (!isCard(card) || !hand.includes(card)) return fail("CARD_NOT_IN_HAND");

  const hands = setSeat(
    state.hands,
    seat,
    hand.filter((c) => c !== card),
  );
  const trick = { leader: state.trick.leader, plays: [...state.trick.plays, { seat, card }] };
  const playedThisHand = [...state.playedThisHand, card];

  if (trick.plays.length < SEAT_COUNT) {
    return ok({ ...state, hands, trick, playedThisHand, turn: nextSeat(seat) });
  }

  const winner = trickWinner(trick.plays);
  return ok({
    ...state,
    hands,
    trick,
    playedThisHand,
    phase: "trickComplete",
    turn: winner,
    lastTrickWinner: winner,
    tricksWon: setSeat(state.tricksWon, winner, state.tricksWon[winner] + 1),
  });
}

/**
 * Moves past a pause the server times:
 * - `trickComplete` → `playing` (next trick, led by the winner), or `handComplete` after the last trick
 * - `handComplete` → `bidding` (next hand, dealer moves clockwise), or `matchComplete` after the last hand
 *
 * Throws in any other phase, which is a caller bug.
 */
export function advance(state: MatchState, rng: Rng): MatchState {
  switch (state.phase) {
    case "trickComplete":
      if (sumSeats(state.tricksWon) < TRICKS_PER_HAND) {
        return { ...state, phase: "playing", trick: { leader: state.turn, plays: [] } };
      }
      return scoreCompletedHand(state);

    case "handComplete":
      if (state.handNumber < state.config.handsPerMatch) {
        return dealHand(
          {
            config: state.config,
            seats: state.seats,
            handNumber: state.handNumber + 1,
            scores: state.scores,
            history: state.history,
          },
          nextSeat(state.dealer),
          rng,
        );
      }
      return { ...state, phase: "matchComplete" };

    default:
      throw new Error(`advance() is not valid in phase "${state.phase}"`);
  }
}

function scoreCompletedHand(state: MatchState): MatchState {
  const bids = mapSeats((seat) => {
    const value = state.bids[seat];
    if (value === null) throw new Error(`Seat ${seat} finished a hand without a bid`);
    return value;
  });
  const points = mapSeats((seat) => scoreHand(bids[seat], state.tricksWon[seat]));

  return {
    ...state,
    phase: "handComplete",
    trick: { leader: state.turn, plays: [] },
    scores: mapSeats((seat) => state.scores[seat] + points[seat]),
    history: [
      ...state.history,
      {
        handNumber: state.handNumber,
        dealer: state.dealer,
        bids,
        tricksWon: state.tricksWon,
        points,
      },
    ],
  };
}
