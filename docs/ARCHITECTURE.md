# Card-32 v2 — Architecture

Status: **Implemented** (branch `v2`; staging deploy pending) · Replaced the v1 `packages/server`, `packages/web` and `packages/common`

This document defines the game rules, system architecture, wire protocol and engineering setup for the v2 rewrite of Card-32. It is the reference for implementation: if code and this document disagree, one of them is a bug.

---

## 1. Goals and non-goals

### Goals

1. **Server-authoritative game.** The server owns all game state, validates every action and computes every outcome. Clients send intents and render what they are told.
2. **No hidden-information leaks.** A client only ever receives its own hand.
3. **Identity the client cannot forge.** Who you are comes from a server-issued session, never from a message payload.
4. **Feature parity with v1**, then a few cheap improvements (turn order, real scoring, reconnect after refresh, private rooms, kick).
5. **Testable by construction.** Game rules are a pure library; the server can be started in-process on an ephemeral port with injected randomness and clock.
6. **Current, maintained tooling.**

### Non-goals (v1 of the rewrite)

Accounts and passwords · persistent storage · bots · spectators · turn timers · voice chat · running more than one server instance · i18n. Section 13 notes how the design leaves room for these.

---

## 2. Game rules

### Glossary

| Term       | Meaning                                                           |
| ---------- | ----------------------------------------------------------------- |
| **Card**   | An integer `1..32`. Higher beats lower. There are no suits.       |
| **Seat**   | `0..3`, clockwise. A player keeps their seat for the whole match. |
| **Trick**  | One card from each of the 4 players. Highest card wins.           |
| **Hand**   | Deal 8 cards each → bidding → 8 tricks → scoring.                 |
| **Match**  | `handsPerMatch` hands (default 5). Highest cumulative score wins. |
| **Dealer** | Rotates clockwise each hand. Chosen at random for hand 1.         |

(v1 used "round" for what is called a _trick_ here.)

### Flow of a hand

1. **Deal.** The 32 cards are shuffled (server CSPRNG) and 8 are dealt to each seat.
2. **Bid.** Starting with the seat after the dealer and going clockwise, each player bids once: an integer `1..8`, the number of tricks they expect to win. Bids are public as soon as they are made. Players see their own cards before bidding.
3. **Play 8 tricks.**
   - The seat after the dealer leads the first trick. The winner of each trick leads the next.
   - Players play in clockwise order. Any card in your hand may be played (no follow-suit rule, as there are no suits).
   - Cards are played **face down**: nobody, including the player, sees the trick's cards while it is in progress (as in v1). When the 4th card is played, all four turn over together, the trick is resolved, and it stays on the table for `revealDelayMs` before the next trick starts.
4. **Score the hand.** For each player with bid `b` and tricks won `t`:
   - `t ≥ b` → **+10·b + (t − b)** (each extra trick is worth 1)
   - `t < b` → **−10·b**

   Examples: bid 3, won 5 → +32. Bid 4, won 2 → −40.
5. The hand summary is shown for `HAND_SUMMARY_MS` (8 s), then the next hand is dealt with the dealer moved one seat clockwise.

### End of match

After `handsPerMatch` hands the match is complete. Players are ranked by cumulative score; equal scores share a rank. The room returns to the lobby, keeping its players, and the host can start another match.

### Abandonment

If a player leaves during a match, or fails to reconnect within the grace period (§6.5), the match is **abandoned**: the room returns to the lobby with the remaining players and everyone is told why. (Bots taking over a seat is a future option, §13.)

---

## 3. System overview

```
┌──────────────────────── Browser (×4 per room) ─────────────────────────┐
│ apps/web  React · Zustand store · socket client                        │
│   renders RoomView / MatchView it receives; sends intents only         │
└───────────────┬──────────────────────────────────────▲─────────────────┘
     POST /sessions (HTTP)          socket.io: intents │ per-player views,
     socket.io: auth.token          + acks             │ chat, notices
┌───────────────▼──────────────────────────────────────┴─────────────────┐
│ apps/server  Node · Fastify · Socket.IO                                │
│   socket layer: auth middleware → rate limit → zod parse → handler     │
│   SessionStore · RoomService (membership, host, join requests)         │
│   MatchOrchestrator (engine + timers + fan-out of views)               │
└───────────────┬────────────────────────────────────────────────────────┘
                │ pure function calls
┌───────────────▼─────────────┐   ┌─────────────────────────────────────┐
│ packages/engine             │   │ packages/protocol                   │
│ rules as a state machine,   │   │ zod schemas, typed event maps,      │
│ no I/O, no clock, RNG input │   │ error codes — used by server & web  │
└─────────────────────────────┘   └─────────────────────────────────────┘
```

### Responsibilities

| Unit       | Owns                                                                             | Must not                                                                 |
| ---------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `engine`   | Rules, legal moves, trick resolution, scoring, per-player projection             | Do I/O, read the clock, call `Math.random`                               |
| `protocol` | Shape of every message in both directions; error codes; limits (lengths, ranges) | Contain logic beyond validation                                          |
| `server`   | Sessions, rooms, authorization, timers, rate limits, broadcasting                | Compute game rules itself (delegates to `engine`)                        |
| `web`      | Rendering, input, local UI state                                                 | Decide any game outcome or trust its own copy of state over the server's |

### Server invariants

These are the properties the v1 review found missing. Each has regression tests (§11).

1. **Identity comes only from the session** bound to the socket at handshake. No handler reads `playerId`, `socketId`, `roomCode`-as-membership, or room/player objects from a payload.
2. **Every inbound payload is parsed by its zod schema** before the handler runs. Unknown keys are stripped; invalid payloads are rejected with `BAD_REQUEST`.
3. **Every state change passes its guard first** (`requireRoom`, `requireHost`, `requirePhase`, …). No mutation happens before authorization.
4. **No message to a player contains another player's hand.** All match data leaves the server through `engine.viewFor(state, playerId)`.
5. **All game outcomes are computed by the engine.**
6. **Timers cannot act on stale state.** Every scheduled callback does nothing if its room is gone, and checks that what it was scheduled for still holds (§6.6).
7. **There is exactly one code path that removes a player from a room**, and it is idempotent.

---

## 4. Repository layout and tooling

```
card-32/
├─ apps/
│  ├─ server/src/
│  │  ├─ main.ts          process entry: load config, listen, graceful shutdown
│  │  ├─ app.ts           createApp({ config, rng, clock }) → { fastify, io } (no listen)
│  │  ├─ config.ts        env parsed with zod; fail fast
│  │  ├─ http/            GET /healthz, POST /sessions
│  │  ├─ sessions/        SessionStore, token generation and hashing
│  │  ├─ rooms/           RoomStore, RoomService, join requests, host migration
│  │  ├─ match/           MatchOrchestrator: engine calls, timers, view fan-out
│  │  ├─ chat/            global and room chat, history buffers
│  │  └─ socket/          auth middleware, handler wrapper, rate limiter, handlers
│  └─ web/src/
│     ├─ app/             router, providers, error boundary
│     ├─ net/             typed socket client, request() with ack + timeout
│     ├─ store/           Zustand store: session, connection, lobby, room, chat
│     ├─ features/        landing · lobby · room · game · chat
│     └─ ui/              shared components (ported from v1 atoms)
├─ packages/
│  ├─ engine/src/         cards · state · apply · advance · scoring · view · rng
│  └─ protocol/src/       schemas · events · errors · limits
├─ e2e/                   Playwright tests (4 browser contexts)
├─ docs/ARCHITECTURE.md
├─ pnpm-workspace.yaml · turbo.json · biome.json · tsconfig.base.json
└─ .github/workflows/ci.yml
```

### Stack

Use the latest stable release of each at scaffold time; the majors below are minimums.

| Area                       | Choice                                                                                | Notes                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package manager / monorepo | **pnpm workspaces + Turborepo**                                                       | Replaces Yarn 1 + Lerna. Turbo caches lint/typecheck/test/build.                                                                                                     |
| Language                   | **TypeScript, strict, ESM**                                                           | `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.                                                                        |
| Runtime                    | **Node 24 LTS**                                                                       | Pinned via `.nvmrc` and `engines`.                                                                                                                                   |
| Internal packages          | Source-only (`exports` → `src/*.ts`)                                                  | Vite compiles them for web; the server bundle includes them. No separate build step for `engine`/`protocol`.                                                         |
| Server HTTP                | **Fastify** + `@fastify/cors`, `@fastify/rate-limit`                                  | Only two routes; Socket.IO attaches to its HTTP server.                                                                                                              |
| Realtime                   | **Socket.IO 4** with typed event generics                                             | Rooms, acks, auto-reconnect, long-polling fallback.                                                                                                                  |
| Validation                 | **zod 4**                                                                             | Single source for types (`z.infer`) and runtime checks, shared by both apps.                                                                                         |
| Logging                    | **pino**                                                                              | Structured JSON; replaces winston. Child loggers carry `sessionId`/`roomCode`.                                                                                       |
| Server build/dev           | **tsdown** (bundle) · **tsx** (watch)                                                 | Bundling avoids Node's refusal to strip types inside `node_modules` workspace links.                                                                                 |
| Web                        | **React 19 + Vite 8 + Tailwind CSS 4**                                                | Lobby and room pages load on demand; zod-free protocol entry points (`@card-32/protocol/errors`, `/limits`, `/routes`) keep the schemas out of the home page bundle. |
| Routing                    | **React Router 8** (data router, `react-router` package)                              |                                                                                                                                                                      |
| Client state               | **Zustand**                                                                           | One store fed by the socket; replaces 4 contexts.                                                                                                                    |
| Drag and drop              | **dnd-kit** (`@dnd-kit/core`, the stable API)                                         | Plus click/tap-to-play for accessibility and mobile.                                                                                                                 |
| Forms                      | **react-hook-form + zod** (same schemas as server)                                    | Replaces Formik + yup.                                                                                                                                               |
| Toasts                     | react-hot-toast (kept)                                                                |                                                                                                                                                                      |
| Icons                      | lucide-react                                                                          | Replaces the Font Awesome CDN stylesheet.                                                                                                                            |
| Removed                    | moment, axios, formik, yup, react-dnd, lerna, winston, jest                           |                                                                                                                                                                      |
| Lint + format              | **Biome**                                                                             | One fast tool for both; replaces ESLint 8 + Prettier.                                                                                                                |
| Tests                      | **Vitest** (all packages) · **fast-check** (engine properties) · **Playwright** (e2e) | Replaces Jest.                                                                                                                                                       |

---

## 5. Engine (`packages/engine`)

A pure library. Every function returns new state; nothing is mutated in place.

### Types (summary; the source of truth is `packages/engine/src/types.ts`)

Per-seat data is stored in 4-element tuples indexed by `Seat` (`Quad<T>`), not maps keyed by player ID.

```ts
type Card = number; // 1..32
type Seat = 0 | 1 | 2 | 3;
type PlayerId = string;
type Quad<T> = readonly [T, T, T, T];
type Rng = (maxExclusive: number) => number; // server: crypto.randomInt; tests: seededRng(seed)

type Phase =
  | "bidding"
  | "playing"
  | "trickComplete" // 4 cards on the table, winner known, waiting for advance()
  | "handComplete" // hand scored, summary shown, waiting for advance()
  | "matchComplete";

interface MatchState {
  config: { handsPerMatch: number };
  seats: Quad<PlayerId>;
  handNumber: number; // 1-based
  dealer: Seat;
  phase: Phase;
  turn: Seat; // whose bid or play is expected; in trickComplete/handComplete, who leads next
  hands: Quad<readonly Card[]>; // each sorted ascending
  bids: Quad<number | null>;
  trick: { leader: Seat; plays: readonly { seat: Seat; card: Card }[] };
  lastTrickWinner: Seat | null;
  tricksWon: Quad<number>;
  playedThisHand: readonly Card[];
  scores: Quad<number>; // cumulative over the match
  history: readonly HandResult[];
}

type Action = { type: "bid"; value: number } | { type: "play"; card: Card };

type EngineError =
  | "NOT_IN_MATCH"
  | "WRONG_PHASE"
  | "NOT_YOUR_TURN"
  | "INVALID_BID"
  | "CARD_NOT_IN_HAND";
```

`apply` checks in this order: player is in the match, phase, turn, then the bid or card itself. Invalid input that only a buggy caller could produce (wrong player count, `advance` in the wrong phase) throws instead of returning an error.

### API

```ts
createMatch(seats, config, rng): MatchState              // picks dealer, deals hand 1, phase = bidding
apply(state, playerId, action): Result<MatchState, EngineError>
advance(state, rng): MatchState                          // trickComplete → playing | handComplete
                                                         // handComplete  → bidding (next hand) | matchComplete
viewFor(state, playerId): MatchView
standings(state): Standing[]
```

`advance` is separate from `apply` so that **timing lives in the server**: the engine says "the trick is complete"; the server decides how long to show it.

### State machine

```mermaid
stateDiagram-v2
  [*] --> bidding: createMatch
  bidding --> bidding: bid (not last)
  bidding --> playing: bid (4th)
  playing --> playing: play (1st–3rd card)
  playing --> trickComplete: play (4th card)
  trickComplete --> playing: advance (tricks left)
  trickComplete --> handComplete: advance (8th trick) + score hand
  handComplete --> bidding: advance (hands left) + rotate dealer + deal
  handComplete --> matchComplete: advance (last hand)
  matchComplete --> [*]
```

### Per-player view

```ts
interface MatchView {
  phase: Phase;
  handNumber: number;
  handsPerMatch: number;
  dealer: Seat;
  turn: Seat;
  you: { seat: Seat; hand: Card[] }; // the ONLY hand in the view
  seats: {
    seat: Seat;
    playerId: PlayerId;
    cardCount: number; // others: count only
    bid: number | null;
    tricksWon: number;
    score: number;
  }[];
  trick: { leader: Seat; plays: { seat: Seat; card: Card | null }[] }; // null = face down, until the trick is complete
  lastTrickWinner: Seat | null;
  playedThisHand: Card[]; // completed tricks only; the trick in progress is face down
  lastHand: HandResult | null; // for the summary screen
  history: HandResult[]; // every finished hand, for the final standings
  standings: Standing[] | null; // set when matchComplete
}
```

### Required properties (fast-check)

- The 32 cards are always conserved: hands + played cards = `{1..32}`, no duplicates.
- In `bidding`/`playing`, the hand sizes of all seats differ by at most 1 and match the trick progress.
- `viewFor(s, p)` never contains a card from another player's hand.
- `apply` with any action from a player whose turn it isn't returns `NOT_YOUR_TURN` and leaves the state unchanged.
- A full random legal game always reaches `matchComplete` after `handsPerMatch` hands.
- Scoring matches the formula in §2 for every `(bid, tricks)` pair.

---

## 6. Server (`apps/server`)

### 6.1 Sessions and identity

A **session** is an anonymous identity: `{ sessionId, playerId, nickname, tokenHash, roomCode | null, lastSeenAt }`. `playerId` is public; the token is secret.

1. The client calls `POST /sessions { nickname }` → `{ token, playerId, nickname }`.
   - `token` = 32 random bytes, base64url. The server stores only `sha256(token)`.
   - Rate-limited per IP (10/min).
2. The client stores the token in **`sessionStorage`** (per tab: two tabs are two players, and a refresh keeps the session) and connects with `io(url, { auth: { token } })`.
3. A Socket.IO `io.use()` middleware resolves the token to a session and sets `socket.data.sessionId`. A missing or unknown token → connection refused with `UNAUTHENTICATED`; the client clears its token and asks for a nickname again (this also happens after a server restart).
4. **One live socket per session.** A newer connection with the same token takes over; the older socket gets `session:replaced` and is disconnected. (Duplicating a browser tab copies `sessionStorage`, so this case is real.)
5. Sessions that aren't in a room expire 30 minutes after their last socket disconnects.

Nickname rules (in `protocol`): 3–12 characters, `[A-Za-z0-9_]`, unique within a room (case-insensitive). `session:rename` and `session:end` (sign out) are allowed only when not in a room; the lobby header offers both.

### 6.2 Rooms

```ts
interface Room {
  code: string; // 6 chars, server-generated
  version: number; // bumped on every change
  hostId: PlayerId;
  settings: RoomSettings;
  members: Map<PlayerId, Member>; // { playerId, nickname, seat, connected, graceTimer? }
  status: "lobby" | "playing";
  match: MatchState | null;
  joinRequests: Map<RequestId, JoinRequest>;
  chat: RingBuffer<ChatMessage>; // last 50
}

interface RoomSettings {
  listed: boolean; // shown in the public rooms list       default true
  autoAcceptJoinRequests: boolean; //                                       default false
  revealDelayMs: number; // 1000..5000, step 500                  default 2000
  handsPerMatch: number; // 1..10                                 default 5
}
```

- **Room codes are generated by the server** from an unambiguous alphabet (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`) with `crypto.randomInt`, retried on collision. (v1 let users pick an ID, and "create" and "join" shared one form, which is how approval was bypassed.)
- A session can be in at most one room.
- Seats are assigned in join order (lowest free seat). The creator is host and takes seat 0.
- Players can join only while `status === "lobby"` and a seat is free.
- Settings can be changed only by the host and only in the lobby.
- `RoomStore` is an interface; v1 of the rewrite uses an in-memory `Map`.

### 6.3 Joining a room

Create and join are **separate operations**. There is no way to enter an existing room except through `room:requestJoin`.

```mermaid
sequenceDiagram
  participant R as Requester
  participant S as Server
  participant H as Host
  R->>S: room:requestJoin { code }
  S->>S: room exists? lobby? seat free? nickname free? not already in a room / pending?
  alt autoAcceptJoinRequests
    S->>S: seat requester
    S-->>R: ack { status: "joined" } + room:state
    S-->>H: room:state + room:notice "X joined"
  else needs approval
    S->>S: create JoinRequest { requestId, playerId, nickname, expiresAt: +30s }
    S-->>R: ack { status: "pending", requestId }
    S-->>H: room:joinRequest { requestId, nickname }
    H->>S: room:respondJoin { requestId, accept }
    S->>S: requireHost; request still valid? re-check seat & nickname
    alt accepted
      S-->>R: room:joinResult { status: "accepted" } + room:state
      S-->>H: room:state + room:notice
    else rejected or expired (30s)
      S-->>R: room:joinResult { status: "rejected" | "expired" }
    end
  end
```

- The requester is identified by their session, and the host refers to the request only by the server-issued `requestId`. No socket IDs or player objects cross the wire.
- One pending request per session; `room:cancelJoin` withdraws it.
- If the room fills or leaves the lobby, pending requests are resolved as `rejected`.

### 6.4 Host

- Host-only actions: `room:respondJoin`, `room:updateSettings`, `room:kick` (lobby only), `match:start` (lobby, 4 players, all connected).
- All go through `requireHost(ctx, room)` **before** any change.
- **Host migration** happens only inside `removePlayer()`: the next occupied seat clockwise from the old host becomes host and receives a `room:notice`. Pending join requests carry over to the new host.

### 6.5 Leaving, disconnecting and reconnecting

- **Explicit leave** (`room:leave`) or **kick** → `removePlayer(room, playerId, reason)` immediately.
- **Disconnect** → mark the member `connected: false`, broadcast state, start a **60 s grace timer**. During grace:
  - The match keeps going until it is that player's turn, then waits (the view shows them as disconnected).
  - If the session reconnects, the timer is cleared, the socket rejoins the room and receives the current `room:state`. A page refresh is just a reconnect.
- **Grace expiry** → `removePlayer(room, playerId, "timeout")`.

`removePlayer()` is the **only** place membership shrinks. It is idempotent (removing an absent player does nothing) and, in order:

1. Clears the member's timers and pending join requests they made.
2. Removes the member and frees the seat; clears the session's `roomCode`.
3. If the room is now empty → deletes the room and clears all its timers. Done.
4. If the removed player was host → migrates host (§6.4).
5. If a match was running → abandons it (`status = "lobby"`, `match = null`, notice to all).
6. Bumps `version`, broadcasts `room:state` to remaining members, updates the rooms list.

### 6.6 Match orchestration and timers

`MatchOrchestrator` is the only caller of the engine.

- `match:start` → `engine.createMatch(seatsInOrder, { handsPerMatch }, rng)`.
- `game:bid` / `game:play` → `engine.apply(state, ctx.playerId, action)`. Engine errors become acks with that error code.
- On entering `trickComplete` → schedule `advance` after `settings.revealDelayMs`.
- On entering `handComplete` → schedule `advance` after `HAND_SUMMARY_MS`.
- After every change → bump `room.version` and send `room:state` **to each member separately** with their own `viewFor`.

Every timer is created through one helper:

```ts
schedule(room, delayMs, fn); // tracked on the room; on fire: no-op if the room was deleted;
// exceptions are logged, never thrown
```

Each callback also checks the specific thing it was scheduled for. A trick or hand pause advances only if `room.match` is still the exact (immutable) state it was scheduled with, so a pause scheduled before the match was abandoned or moved on does nothing. (A check on `room.version` would be too broad: a player disconnecting bumps the version and would cancel an unrelated pause.) Join-request expiry and the reconnect grace timer are cancelled directly when the request is answered or the player returns.

All timers for a room are tracked so they can be cleared when the room is deleted.

Because Node runs handlers one at a time and each handler is synchronous with respect to room state, there are no race conditions between actions; the timer checks above cover the only async path.

### 6.7 Socket handler pipeline

Every client→server event is registered through one wrapper:

```ts
on("game:play", PlayInput, (ctx, input) => {
  const room = ctx.requireRoom();
  ctx.requirePhase(room, "playing");
  return matches.play(room, ctx.playerId, input.card);
});
```

The wrapper, in order:

1. Checks that the last argument is a function (the ack). If not, the event is dropped.
2. Applies the rate limit for the event's class (§6.8) → `RATE_LIMITED`.
3. Parses the payload with the event's zod schema → `BAD_REQUEST`.
4. Builds `ctx` from `socket.data.sessionId` (`ctx.session`, `ctx.playerId`, guard helpers).
5. Runs the handler. Thrown `AppError(code)` → `{ ok: false, error }`. Any other exception → logged with context, `INTERNAL` returned.
6. Acks `{ ok: true, data }`.

### 6.8 Abuse limits

| Limit                         | Value                                                             |
| ----------------------------- | ----------------------------------------------------------------- |
| Socket.IO `maxHttpBufferSize` | 16 KB                                                             |
| Chat message length           | 1–300 characters after trimming                                   |
| Chat rate                     | 5 messages / 5 s per session (global and room counted separately) |
| Game and room actions         | 10 / s per session                                                |
| `POST /sessions`              | 10 / min per IP                                                   |
| Join request lifetime         | 30 s                                                              |
| Rooms list broadcasts         | coalesced, at most 2 / s                                          |

### 6.9 Configuration

`config.ts` parses `process.env` with zod at startup and exits with a readable error if anything is wrong. Nothing else reads `process.env`.

| Variable              | Default                                | Notes                                                                                    |
| --------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------- |
| `PORT`                | `5000`                                 |                                                                                          |
| `NODE_ENV`            | `development`                          |                                                                                          |
| `ALLOWED_ORIGINS`     | `http://localhost:5173` in development | Comma-separated. **Required** in production. Applied to both Fastify CORS and Socket.IO. |
| `LOG_LEVEL`           | `info`                                 |                                                                                          |
| `TRUST_PROXY`         | `false`                                | Needed for correct per-IP rate limits behind a proxy.                                    |
| `SESSIONS_PER_MINUTE` | `10`                                   | `POST /sessions` per IP per minute. Raised only for the end-to-end test server.          |

In development, env files are loaded by Node itself (`node --env-file-if-exists=.env`), so there is no import-order problem. `.env.example` lives in `apps/server/`.

### 6.10 Lifecycle

- `GET /healthz` → `200 { ok: true }`.
- On `SIGTERM`: stop accepting connections, emit `server:shutdown` to all sockets, close within 10 s. All rooms are lost on restart; clients get `UNAUTHENTICATED` on reconnect and start over. This is acceptable without persistence and is shown to users as "Server restarted".

---

## 7. Protocol (`packages/protocol`)

The source of truth is `packages/protocol`. Client→server events are defined in one registry, `clientEvents`, which gives each event its zod schema and rate-limit class; the server registers handlers from it, so no event can skip validation. Server→client payloads are plain TypeScript types, since the server builds them. Both apps import the typed `ClientToServerEvents` / `ServerToClientEvents` maps used as Socket.IO generics.

### Acknowledgements

Every client→server event takes an ack:

```ts
type Ack<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };
```

The web client wraps this in `request(event, payload)` using `emitWithAck` with a 5 s timeout, returning a promise.

### Client → server

| Event                 | Payload                                | Who                                      | Ack data                                                                    |
| --------------------- | -------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------- |
| `session:rename`      | `{ nickname }`                         | not in a room                            | `{ nickname }`                                                              |
| `session:end`         | `{}`                                   | not in a room                            | `null`; ends the session (sign out) and withdraws any join request          |
| `lobby:subscribe`     | `{}`                                   | any                                      | `RoomSummary[]`                                                             |
| `chat:global`         | `{ text }`                             | any                                      | —                                                                           |
| `room:create`         | `{ settings?: Partial<RoomSettings> }` | not in a room                            | `{ code }`                                                                  |
| `room:requestJoin`    | `{ code }`                             | not in a room                            | `{ status: "joined", code } \| { status: "pending", requestId, expiresAt }` |
| `room:cancelJoin`     | `{ requestId }`                        | requester                                | —                                                                           |
| `room:respondJoin`    | `{ requestId, accept }`                | host                                     | —                                                                           |
| `room:updateSettings` | `{ patch: Partial<RoomSettings> }`     | host, lobby                              | `RoomSettings`                                                              |
| `room:kick`           | `{ playerId }`                         | host, lobby                              | —                                                                           |
| `room:leave`          | `{}`                                   | member                                   | —                                                                           |
| `chat:room`           | `{ text }`                             | member                                   | —                                                                           |
| `match:start`         | `{}`                                   | host, lobby, 4 connected                 | —                                                                           |
| `game:bid`            | `{ value: 1..8 }`                      | member, bidding, your turn               | —                                                                           |
| `game:play`           | `{ card: 1..32 }`                      | member, playing, your turn, card in hand | —                                                                           |

### Server → client

| Event                      | Payload                                                   | Sent to                               |
| -------------------------- | --------------------------------------------------------- | ------------------------------------- |
| `session:ready`            | `{ playerId, nickname, roomCode \| null }`                | the socket, after connect/reconnect   |
| `session:replaced`         | `{}`                                                      | the older socket of a session         |
| `lobby:rooms`              | `RoomSummary[]` (listed rooms only)                       | subscribed sockets                    |
| `chat:history`             | `{ scope, messages: ChatMessage[] }`                      | the socket, on subscribe / room entry |
| `chat:message`             | `ChatMessage`                                             | global or room                        |
| `room:state`               | `RoomView` (includes `MatchView` for that player)         | each member, individually             |
| `room:joinRequest`         | `{ requestId, nickname, expiresAt }`                      | host                                  |
| `room:joinRequestResolved` | `{ requestId }`                                           | host                                  |
| `room:joinResult`          | `{ code, status: "accepted" \| "rejected" \| "expired" }` | requester                             |
| `room:removed`             | `{ code, reason: "kicked" \| "timeout" \| "closed" }`     | removed player                        |
| `room:notice`              | `{ kind, text }`                                          | room members (for toasts)             |
| `server:shutdown`          | `{}`                                                      | all                                   |

`room:state` is the **only** source of room and match state for the client. Notices are purely cosmetic.

```ts
interface RoomSummary {
  // public: no player IDs
  code: string;
  hostNickname: string;
  playerCount: number;
  status: "lobby" | "playing";
  autoAccept: boolean;
}

interface RoomView {
  code: string;
  version: number;
  status: "lobby" | "playing";
  hostId: PlayerId;
  youAreHost: boolean;
  settings: RoomSettings;
  members: { playerId: PlayerId; nickname: string; seat: Seat; connected: boolean }[];
  match: MatchView | null;
}

interface ChatMessage {
  id: string;
  scope: "global" | "room";
  from: { playerId: PlayerId; nickname: string }; // filled by the server from the session
  text: string;
  sentAt: string; // ISO 8601
}
```

### Error codes

`BAD_REQUEST` · `UNAUTHENTICATED` · `RATE_LIMITED` · `NOT_FOUND` · `ALREADY_IN_ROOM` · `NOT_IN_ROOM` · `NOT_HOST` · `ROOM_FULL` · `ROOM_IN_MATCH` · `NAME_TAKEN` · `REQUEST_PENDING` · `PLAYERS_NOT_READY` · `NOT_IN_MATCH` · `WRONG_PHASE` · `NOT_YOUR_TURN` · `INVALID_BID` · `CARD_NOT_IN_HAND` · `INTERNAL`

---

## 8. Web client (`apps/web`)

### Routes

| Path          | Screen                                                                                      | Guard                                           |
| ------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `/`           | Landing (ported from v1)                                                                    | —                                               |
| `/play`       | Nickname prompt if no session; otherwise rooms list, create room, join by code, global chat | —                                               |
| `/room/:code` | Lobby (seats, settings, join requests, start) or game table, plus room chat                 | Must be a member; otherwise redirect to `/play` |

### State

One Zustand store, written only by socket listeners and by successful acks:

```
session      { playerId, nickname } | null
connection   "connecting" | "connected" | "reconnecting" | "offline"
lobby        RoomSummary[]
room         RoomView | null          ← replaced wholesale on every room:state
joinRequests (host)  pending requests
outgoingJoin (requester)  pending request
chat         { global: ChatMessage[], room: ChatMessage[] }  (capped at 100)
```

Components read from the store with selectors and call actions in `net/` (e.g. `play(card)`), which return the ack as a promise. **The client never edits `room` locally**: no optimistic updates in v1, since the server answers in milliseconds and correctness matters more.

`room.version` is compared on arrival; an older version than the one held is ignored.

### Game table

- Your hand: drag a card onto the table (dnd-kit) **or** tap/click it, then confirm. Enabled only when `match.phase === "playing"` and `match.turn === you.seat`.
- Other seats: name, connection state, card count (face-down), bid, tricks won, score.
- Turn indicator; "waiting for X to reconnect" during grace.
- `trickComplete`: the four cards flip and the winner is highlighted (the existing FlipCard animation).
- While players bid, the middle of the table shows the bids so far and who bids next. On your turn a bid panel replaces your hand under the table (not a dialog, so the table stays in view), with your strongest cards outlined and what each bid scores.
- Hand summary on the table from `lastHand`; final standings as a full screen from `standings` and `history` (every hand's points).

### Waiting room

- Invite link `/join/:code`: opening it picks a nickname if needed, then asks the host for a seat.
- Join requests show in the open seat they would take; during a match they float in a corner.
- Match settings are edited on the page and saved as they change (host only; others see them read-only).

### Reconnect

The Socket.IO client reconnects automatically with the same `auth.token`. On `session:ready` with a `roomCode`, the app routes to `/room/:code` and waits for `room:state`. On `UNAUTHENTICATED`, it clears the token and goes to `/play`.

---

## 9. How v1 review findings are addressed

| v1 finding                                                                 | v2 design                                                                           |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| All hands broadcast to the room                                            | Match data only leaves through `viewFor` (§5), sent per player (§6.6)               |
| `JOIN_ROOM` let anyone into an existing room                               | Create and join are separate; join only through approval or auto-accept (§6.3)      |
| Settings saved before the host check                                       | `requireHost` runs before any change (§6.4, invariant 3)                            |
| Client-supplied `player`, `room`, `socketId`, `roomCreatorId` trusted      | Identity from session token; requests referenced by server `requestId` (§6.1, §6.3) |
| Round winner and scores computed in the host's browser                     | Engine computes everything (§5)                                                     |
| Card plays not checked (owner, turn, once per trick)                       | `engine.apply` checks turn, phase, card ownership                                   |
| Anyone could start or restart the game                                     | `match:start` is host-only, lobby-only                                              |
| Chat username chosen by the client                                         | `from` filled by the server from the session                                        |
| Leave then disconnect processed twice; room deleted under remaining player | Single idempotent `removePlayer()` (§6.5)                                           |
| New-host notification crashed on sockets without a player                  | Host migration is plain state change + `room:state`; no socket scanning             |
| Host disconnect never migrated host                                        | Grace period, then `removePlayer()` migrates                                        |
| `.env` read after config was evaluated                                     | Zod-parsed config; Node loads the env file (§6.9)                                   |
| `cors()` ignored `ALLOWED_ORIGINS`                                         | One origin list for HTTP and Socket.IO                                              |
| No server-side input validation                                            | Zod on every payload (§6.7)                                                         |
| Types and event names duplicated                                           | One `protocol` package used by both apps                                            |
| Tests opened port 5000 and shared global state                             | `createApp()` without `listen`; each test builds its own app (§11)                  |
| Refresh lost your seat                                                     | Session in `sessionStorage` + grace period reconnect                                |

---

## 10. Security notes

- The token is the only credential. It is random, stored hashed on the server, kept in `sessionStorage` (not readable by other origins), and never logged.
- `playerId`s are public by design; they grant nothing.
- All user text is rendered as text by React; no `dangerouslySetInnerHTML` anywhere (enforced by Biome rule).
- Shuffling uses `crypto.randomInt` (Fisher–Yates), not `Math.random`.
- Production requires an explicit `ALLOWED_ORIGINS`.
- Logs include `sessionId` and `roomCode`, never tokens or chat text.

---

## 11. Testing strategy

| Layer      | Tool                        | What                                                                                            |
| ---------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| `engine`   | Vitest + fast-check         | Every rule in §2, every `EngineError`, scoring table, the properties in §5, full seeded matches |
| `protocol` | Vitest                      | Schema limits and rejection of malformed input                                                  |
| `server`   | Vitest + `socket.io-client` | `createApp({ rng: seeded, clock: fake })` on port 0, 1–5 clients per test                       |
| `web`      | Vitest + Testing Library    | Store reducers, game table enabling/disabling, join-request UI                                  |
| End-to-end | Playwright                  | 4 browser contexts: create, request, approve, play a full hand; refresh mid-hand and continue   |

### Server regression tests for the v1 findings (must exist before v2 ships)

- A non-member cannot enter a room by any event other than an approved `room:requestJoin`.
- A non-host gets `NOT_HOST` for settings, kick, respond and start, **and room state is unchanged afterwards**.
- Extra fields in payloads (`playerId`, `socketId`, `room`, `from`) are ignored.
- No `room:state` sent to player A ever contains player B's cards (checked across a full seeded match).
- Playing out of turn, a card not in hand, or twice in a trick is rejected.
- Leave followed by disconnect leaves the remaining player's room intact.
- Host leave and host grace-timeout both migrate the host; the new host receives the next join request.
- A timer scheduled before a match was abandoned does nothing when it fires.

### Coverage

`engine`: 95% lines and branches (it is small and pure). `server`: 80%. Enforced in CI.

---

## 12. CI and deployment

**CI** (GitHub Actions, on push and pull request to `dev` and `master`):

1. `pnpm install --frozen-lockfile`
2. `turbo run lint typecheck test build` (Turbo cache keyed on inputs)
3. Separate `e2e` job: installs Playwright's Chromium, starts the server and a production build of the web app (`vite preview`) on test ports (5100, 5174), runs `e2e/`, and uploads the report and traces on failure. Locally, `pnpm e2e` drives the installed Chrome instead, so no browser download is needed.

**Deployment**

- `web`: static build on Netlify, configured by `netlify.toml` at the repository root. Set `VITE_SERVER_URL` in the site's environment to the server's public URL (read at build time).
- `server`: the image from `apps/server/Dockerfile` (build context: repository root), on any host with WebSocket support (e.g. Fly.io, Render, Railway). It runs as the `node` user, exposes port 5000 with a `/healthz` health check, and needs `ALLOWED_ORIGINS` set to the web origin. The runtime image holds only `dist/` and the npm runtime dependencies (`pnpm deploy --prod`).
- One instance only (state is in memory). See §13 for scaling.

---

## 13. Future extensions the design allows

| Extension                   | Where it fits                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Multiple server instances   | Implement `RoomStore` on Redis, or route each room code to one instance (sticky sessions + `@socket.io/redis-adapter`)          |
| Persistence / match history | Persist `HandResult`s at `handComplete`; `RoomStore` implementation                                                             |
| Accounts                    | Replace anonymous `POST /sessions` with an auth provider issuing the same session token                                         |
| Bots                        | A bot is a member with no socket whose moves come from a policy over `viewFor`; plugs into `removePlayer` instead of abandoning |
| Turn timers                 | `schedule(room, turnMs, autoPlay)` using the existing versioned timers                                                          |
| Spectators                  | A view projection with no hand; members with `seat: null`                                                                       |

---

## 14. Implementation plan

Each phase ends with green CI. Steps 1–6 are done on `v2` except the staging deploy and play-test, and the merge into `dev`.

1. **Scaffold** — pnpm workspace, Turborepo, Biome, `tsconfig.base.json`, Vitest, CI. v1 packages stay untouched until step 6.
2. **`engine`** — rules, scoring, views, property tests. No UI or server needed to verify the game.
3. **`protocol`** — schemas, event maps, error codes, limits.
4. **`server`** — config, sessions, rooms and join flow, chat, match orchestration, timers; integration and regression tests from §11.
5. **`web`** — store and socket layer, then port v1 screens and components onto it; game table with dnd-kit and tap-to-play.
6. **End-to-end and cut-over** — Playwright suite, deploy to staging, play-test, then remove v1 packages and merge `v2` into `dev`.

### Feature parity checklist (v1 → v2)

- [x] Landing page
- [x] Rooms list with live updates
- [x] Global chat with emoji picker
- [x] Create room / join by code / join from list
- [x] Join requests: approve, reject, expire; auto-accept setting
- [x] Room chat
- [x] Room settings (reveal delay, auto-accept)
- [x] Host migration on leave
- [x] Deal, bid, play tricks, trick reveal animation
- [x] Leaderboard / standings

New in v2: turn order · bid-based scoring · multi-hand matches · reconnect after refresh · private (unlisted) rooms · kick · hand summary screen.

---

## 15. Decisions made in this draft

These were chosen for the rewrite and can be revisited during review:

| Decision                | Choice                                          | v1 behaviour                      |
| ----------------------- | ----------------------------------------------- | --------------------------------- |
| Turn order              | Fixed clockwise; trick winner leads             | Anyone could play any time        |
| Scoring                 | +10·bid + overtricks if made, −10·bid if missed | Tricks won only; bid was cosmetic |
| Match length            | 5 hands default, 1–10 configurable              | Single hand                       |
| Room IDs                | Server-generated 6-char codes                   | User-chosen 5–8 chars             |
| Nickname length         | 3–12 characters                                 | 3–6 characters                    |
| Player leaves mid-match | Match abandoned, room back to lobby             | Game silently reset               |
| Disconnect grace        | 60 s                                            | None                              |
| Join request expiry     | 30 s, enforced by server                        | 10 s, UI only                     |
| Persistence             | None (in memory, single instance)               | None                              |
