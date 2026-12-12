export const ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHENTICATED",
  "RATE_LIMITED",
  "NOT_FOUND",
  "ALREADY_IN_ROOM",
  "NOT_IN_ROOM",
  "NOT_HOST",
  "ROOM_FULL",
  "ROOM_IN_MATCH",
  "NAME_TAKEN",
  "REQUEST_PENDING",
  "PLAYERS_NOT_READY",
  // Engine errors, passed through unchanged
  "NOT_IN_MATCH",
  "WRONG_PHASE",
  "NOT_YOUR_TURN",
  "INVALID_BID",
  "CARD_NOT_IN_HAND",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Default user-facing text for each code. Handlers may send a more specific message. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  BAD_REQUEST: "That request was not valid.",
  UNAUTHENTICATED: "Your session has expired. Please choose a nickname again.",
  RATE_LIMITED: "You're doing that too often. Please slow down.",
  NOT_FOUND: "Not found.",
  ALREADY_IN_ROOM: "You're already in a room.",
  NOT_IN_ROOM: "You're not in a room.",
  NOT_HOST: "Only the host can do that.",
  ROOM_FULL: "That room is full.",
  ROOM_IN_MATCH: "That room is in the middle of a match.",
  NAME_TAKEN: "Someone in that room already has your nickname.",
  REQUEST_PENDING: "You already have a join request waiting.",
  PLAYERS_NOT_READY: "The match needs 4 connected players.",
  NOT_IN_MATCH: "You're not playing in this match.",
  WRONG_PHASE: "You can't do that right now.",
  NOT_YOUR_TURN: "It's not your turn.",
  INVALID_BID: "Bids must be a whole number from 1 to 8.",
  CARD_NOT_IN_HAND: "You don't have that card.",
  INTERNAL: "Something went wrong on the server.",
};

export interface AckError {
  readonly code: ErrorCode;
  readonly message: string;
}

/** The response to every client→server event. */
export type Ack<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: AckError };

export const ackOk = <T>(data: T): Ack<T> => ({ ok: true, data });

export const ackError = (code: ErrorCode, message: string = ERROR_MESSAGES[code]): Ack<never> => ({
  ok: false,
  error: { code, message },
});
