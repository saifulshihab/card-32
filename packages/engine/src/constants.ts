/** Number of players (and seats) in a match. */
export const SEAT_COUNT = 4;

/** Cards are the integers 1..DECK_SIZE. */
export const DECK_SIZE = 32;

/** Cards dealt to each seat per hand; also the number of tricks in a hand. */
export const CARDS_PER_SEAT = DECK_SIZE / SEAT_COUNT;
export const TRICKS_PER_HAND = CARDS_PER_SEAT;

export const MIN_BID = 1;
export const MAX_BID = TRICKS_PER_HAND;

export const MIN_HANDS_PER_MATCH = 1;
export const MAX_HANDS_PER_MATCH = 10;

/** Points per bid trick when a bid is made, and lost per bid trick when it is missed. */
export const POINTS_PER_BID_TRICK = 10;
