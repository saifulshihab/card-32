// Realistic room and match views, built with the real engine rather than written by hand.
import {
  apply,
  createMatch,
  type MatchState,
  type PlayerId,
  seededRng,
  viewFor,
} from "@card-32/engine";
import { DEFAULT_ROOM_SETTINGS, type RoomView } from "@card-32/protocol";

export const PLAYERS = ["p-alice", "p-bob", "p-carol", "p-dave"] as const;
export const NAMES: Record<string, string> = {
  "p-alice": "alice",
  "p-bob": "bob",
  "p-carol": "carol",
  "p-dave": "dave",
};

export function newMatch(seed = 1): MatchState {
  return createMatch(PLAYERS, { handsPerMatch: 2 }, seededRng(seed));
}

/** Applies actions as whoever's turn it is. */
export function act(
  state: MatchState,
  ...actions: ({ type: "bid"; value: number } | { type: "play"; card: number })[]
) {
  let next = state;
  for (const action of actions) {
    const result = apply(next, next.seats[next.turn], action);
    if (!result.ok) throw new Error(result.error);
    next = result.state;
  }
  return next;
}

export const bidAll = (state: MatchState, value = 2) =>
  act(state, ...Array.from({ length: 4 }, () => ({ type: "bid" as const, value })));

export function roomView(
  viewer: PlayerId,
  options: {
    match?: MatchState | null;
    members?: number;
    host?: PlayerId;
    disconnected?: PlayerId[];
  } = {},
): RoomView {
  const { match = null, members = 4, host = PLAYERS[0], disconnected = [] } = options;
  return {
    code: "ABC234",
    version: 1,
    status: match && match.phase !== "matchComplete" ? "playing" : "lobby",
    hostId: host,
    youAreHost: viewer === host,
    settings: DEFAULT_ROOM_SETTINGS,
    members: PLAYERS.slice(0, members).map((playerId, seat) => ({
      playerId,
      nickname: NAMES[playerId] as string,
      seat: seat as 0 | 1 | 2 | 3,
      connected: !disconnected.includes(playerId),
    })),
    match: match ? viewFor(match, viewer) : null,
  };
}

/** The player whose turn it is. */
export const turnPlayer = (state: MatchState): PlayerId => state.seats[state.turn];
