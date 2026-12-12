/** A card is an integer 1..32. Higher beats lower; there are no suits. */
export type Card = number;

/** Seats are numbered clockwise. */
export type Seat = 0 | 1 | 2 | 3;

export type PlayerId = string;

/** One value per seat, indexed by `Seat`. */
export type Quad<T> = readonly [T, T, T, T];

/**
 * Returns an integer in `[0, maxExclusive)`.
 * The server passes `crypto.randomInt`; tests pass a seeded generator.
 */
export type Rng = (maxExclusive: number) => number;

export type Phase =
  /** Players bid in turn, starting left of the dealer. */
  | "bidding"
  /** Players play one card each in turn. */
  | "playing"
  /** Four cards are on the table and the winner is known; waiting for `advance`. */
  | "trickComplete"
  /** All tricks are played and the hand is scored; waiting for `advance`. */
  | "handComplete"
  /** All hands are played. Terminal. */
  | "matchComplete";

export interface MatchConfig {
  readonly handsPerMatch: number;
}

export interface Play {
  readonly seat: Seat;
  readonly card: Card;
}

export interface Trick {
  readonly leader: Seat;
  readonly plays: readonly Play[];
}

export interface HandResult {
  readonly handNumber: number;
  readonly dealer: Seat;
  readonly bids: Quad<number>;
  readonly tricksWon: Quad<number>;
  readonly points: Quad<number>;
}

export interface MatchState {
  readonly config: MatchConfig;
  readonly seats: Quad<PlayerId>;
  /** 1-based. */
  readonly handNumber: number;
  readonly dealer: Seat;
  readonly phase: Phase;
  /**
   * Whose bid or play is expected. In `trickComplete` and `handComplete` this is the
   * winner of the last trick, who leads next.
   */
  readonly turn: Seat;
  readonly hands: Quad<readonly Card[]>;
  /** `null` until that seat has bid in the current hand. */
  readonly bids: Quad<number | null>;
  readonly trick: Trick;
  readonly lastTrickWinner: Seat | null;
  readonly tricksWon: Quad<number>;
  /** Every card played in the current hand, in order, including the current trick. */
  readonly playedThisHand: readonly Card[];
  /** Cumulative over the match. */
  readonly scores: Quad<number>;
  readonly history: readonly HandResult[];
}

export type Action =
  | { readonly type: "bid"; readonly value: number }
  | { readonly type: "play"; readonly card: Card };

export type EngineError =
  | "NOT_IN_MATCH"
  | "WRONG_PHASE"
  | "NOT_YOUR_TURN"
  | "INVALID_BID"
  | "CARD_NOT_IN_HAND";

export type ApplyResult =
  | { readonly ok: true; readonly state: MatchState }
  | { readonly ok: false; readonly error: EngineError };

export interface Standing {
  readonly seat: Seat;
  readonly playerId: PlayerId;
  readonly score: number;
  /** Competition ranking: equal scores share a rank, and the next rank is skipped (1, 1, 3, 4). */
  readonly rank: number;
}

export interface SeatView {
  readonly seat: Seat;
  readonly playerId: PlayerId;
  /** Other players' cards are never revealed; only how many they hold. */
  readonly cardCount: number;
  readonly bid: number | null;
  readonly tricksWon: number;
  readonly score: number;
}

/** A play as a player sees it. `card` is null while the trick is in progress (face down). */
export interface TrickPlayView {
  readonly seat: Seat;
  readonly card: Card | null;
}

export interface TrickView {
  readonly leader: Seat;
  readonly plays: readonly TrickPlayView[];
}

/** What one player is allowed to see. Contains only that player's own hand. */
export interface MatchView {
  readonly phase: Phase;
  readonly handNumber: number;
  readonly handsPerMatch: number;
  readonly dealer: Seat;
  readonly turn: Seat;
  readonly you: { readonly seat: Seat; readonly hand: readonly Card[] };
  readonly seats: readonly SeatView[];
  /** Played cards stay face down (null) until the fourth card completes the trick. */
  readonly trick: TrickView;
  readonly lastTrickWinner: Seat | null;
  /** Cards from completed tricks this hand; the trick in progress is not included. */
  readonly playedThisHand: readonly Card[];
  readonly lastHand: HandResult | null;
  /** Every finished hand of the match, oldest first. Bids and points are public. */
  readonly history: readonly HandResult[];
  /** Set only when the match is complete. */
  readonly standings: readonly Standing[] | null;
}
