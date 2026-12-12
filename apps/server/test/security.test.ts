// Regression tests for the findings of the v1 review. See docs/ARCHITECTURE.md §9 and §11.
// Each test attempts what was possible in v1 and checks the server refuses it.
import type { Card } from "@card-32/engine";
import { TIMING } from "@card-32/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fillRoom, type TestClient, TestServer } from "./harness";

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start(3);
});
afterEach(async () => {
  await server.close();
});

async function players<const Names extends readonly string[]>(
  ...names: Names
): Promise<{ [K in keyof Names]: TestClient }> {
  return (await Promise.all(names.map((name) => server.connect(name)))) as {
    [K in keyof Names]: TestClient;
  };
}

/** A snapshot of the server-side room, for checking that a rejected action changed nothing. */
function snapshot(code: string) {
  const room = server.app.rooms.get(code);
  if (!room) return null;
  return {
    version: room.version,
    hostId: room.hostId,
    status: room.status,
    settings: { ...room.settings },
    members: [...room.members.keys()].sort(),
    joinRequests: [...room.joinRequests.keys()].sort(),
  };
}

const MATCH_VIEW_KEYS = [
  "dealer",
  "handNumber",
  "handsPerMatch",
  "history",
  "lastHand",
  "lastTrickWinner",
  "phase",
  "playedThisHand",
  "seats",
  "standings",
  "trick",
  "turn",
  "you",
];
const SEAT_VIEW_KEYS = ["bid", "cardCount", "playerId", "score", "seat", "tricksWon"];
/** A finished hand's public record: bids, tricks won and points. No cards. */
const HAND_RESULT_KEYS = ["bids", "dealer", "handNumber", "points", "tricksWon"];

describe("v1 finding: anyone could enter a room without approval", () => {
  it("offers no way into an existing room except an approved request", async () => {
    const [host, outsider] = await players("host", "outsider");
    const { code } = await host.ok("room:create", {});
    const before = snapshot(code);

    // The v1 event that joined directly, and its join-response spoof, have no handler.
    const raw = outsider.socket as unknown as { emit(e: string, ...a: unknown[]): void };
    raw.emit("join::room", { roomId: code, username: "outsider" }, () => {});
    raw.emit("join::request::accepted", {
      data: { room: { roomId: code }, player: { playerId: host.playerId } },
    });

    // Every room event from a non-member is refused.
    expect(await outsider.error("chat:room", { text: "hi" })).toBe("NOT_IN_ROOM");
    expect(await outsider.error("match:start", {})).toBe("NOT_IN_ROOM");
    expect(await outsider.error("game:bid", { value: 1 })).toBe("NOT_IN_ROOM");
    expect(await outsider.error("room:leave", {})).toBe("NOT_IN_ROOM");
    expect(await outsider.error("room:updateSettings", { patch: { listed: false } })).toBe(
      "NOT_IN_ROOM",
    );

    // Creating a room never puts you in someone else's room.
    const created = await outsider.ok("room:create", {});
    expect(created.code).not.toBe(code);

    await server.settle();
    expect(snapshot(code)).toEqual(before);
  });

  it("does not let a requester approve their own request", async () => {
    const [host, guest] = await players("host", "guest");
    const { code } = await host.ok("room:create", {});
    const outcome = await guest.ok("room:requestJoin", { code });
    if (outcome.status !== "pending") throw new Error("expected pending");

    expect(
      await guest.error("room:respondJoin", { requestId: outcome.requestId, accept: true }),
    ).toBe("NOT_IN_ROOM");
    expect(server.app.rooms.get(code)?.members.has(guest.playerId)).toBe(false);
  });
});

describe("v1 finding: non-hosts could change settings and admit players", () => {
  it("refuses every host action from a member, leaving the room unchanged", async () => {
    const [host, member, guest] = await players("host", "member", "guest");
    const code = await fillRoom(host, [member]);
    const outcome = await guest.ok("room:requestJoin", { code });
    if (outcome.status !== "pending") throw new Error("expected pending");
    await host.waitFor("room:joinRequest");
    const before = snapshot(code);

    expect(
      await member.error("room:updateSettings", {
        patch: { autoAcceptJoinRequests: true, revealDelayMs: 5000 },
      }),
    ).toBe("NOT_HOST");
    expect(
      await member.error("room:respondJoin", { requestId: outcome.requestId, accept: true }),
    ).toBe("NOT_HOST");
    expect(await member.error("room:kick", { playerId: host.playerId })).toBe("NOT_HOST");
    expect(await member.error("match:start", {})).toBe("NOT_HOST");

    await server.settle();
    expect(snapshot(code)).toEqual(before);
    expect(guest.all("room:joinResult")).toEqual([]);
  });
});

describe("v1 finding: identity and sender were taken from the payload", () => {
  it("ignores identity fields smuggled into payloads", async () => {
    const [host, member] = await players("host", "member");
    const code = await fillRoom(host, [member]);
    const asHost = { playerId: host.playerId, socketId: host.socket.id, isHost: true };

    // Claiming to be the host does not grant host actions.
    expect(
      await member.error("room:updateSettings", { patch: { listed: false }, ...asHost } as never),
    ).toBe("NOT_HOST");

    // Chat is attributed from the session, whatever the payload claims.
    await member.ok("chat:room", {
      text: "trust me",
      from: { playerId: host.playerId, nickname: "host" },
      username: "host",
    } as never);
    const message = await host.waitFor("chat:message");
    expect(message.from).toEqual({ playerId: member.playerId, nickname: "member" });

    expect(server.app.rooms.get(code)?.settings.listed).toBe(true);
  });
});

describe("v1 finding: every player received every hand", () => {
  it("never sends a player any other player's hand during a full match", async () => {
    const all = await players("alice", "bob", "carol", "dave");
    const [host, ...others] = all;
    await fillRoom(host, others);
    await host.ok("room:updateSettings", { patch: { handsPerMatch: 1 } });
    await host.ok("match:start", {});

    // Play the hand out: lowest card each time.
    for (;;) {
      const version = Math.max(...all.map((c) => c.room?.version ?? 0));
      await Promise.all(all.map((c) => c.waitForRoom((r) => r.version >= version)));
      const match = host.room?.match;
      if (!match || match.phase === "matchComplete") break;
      const before = host.room?.version ?? 0;
      if (match.phase === "trickComplete")
        server.clock.advance(host.room?.settings.revealDelayMs ?? 0);
      else if (match.phase === "handComplete") server.clock.advance(TIMING.handSummaryMs);
      else {
        const turnId = match.seats.find((s) => s.seat === match.turn)?.playerId;
        const player = all.find((c) => c.playerId === turnId) as TestClient;
        if (match.phase === "bidding") await player.ok("game:bid", { value: 1 });
        else await player.ok("game:play", { card: player.room?.match?.you.hand[0] as Card });
      }
      await host.waitForRoom((r) => r.version > before);
    }

    for (const client of all) {
      const views = client.all("room:state").flatMap((r) => (r.match ? [r.match] : []));
      expect(views.length).toBeGreaterThan(40);
      const dealt = new Set(views[0]?.you.hand);
      expect(dealt.size).toBe(8);
      for (const view of views) {
        // Structurally, a view has no field that could carry other hands…
        expect(Object.keys(view).sort()).toEqual(MATCH_VIEW_KEYS);
        for (const seat of view.seats) expect(Object.keys(seat).sort()).toEqual(SEAT_VIEW_KEYS);
        for (const hand of [...view.history, ...(view.lastHand ? [view.lastHand] : [])]) {
          expect(Object.keys(hand).sort()).toEqual(HAND_RESULT_KEYS);
        }
        // …and the one hand it does carry is always this player's own.
        for (const card of view.you.hand) expect(dealt.has(card)).toBe(true);
        // Cards on the table stay face down until the trick is complete.
        if (view.phase === "playing") {
          expect(view.trick.plays.every((p) => p.card === null)).toBe(true);
        }
      }
    }
  });
});

describe("v1 finding: plays and results were decided by clients", () => {
  it("rejects playing out of turn, a card not held, and twice in one trick", async () => {
    const all = await players("alice", "bob", "carol", "dave");
    const [host, ...others] = all;
    await fillRoom(host, others);
    await host.ok("match:start", {});
    const turnClient = () => {
      const m = host.room?.match;
      const id = m?.seats.find((s) => s.seat === m.turn)?.playerId;
      return all.find((c) => c.playerId === id) as TestClient;
    };
    const sync = async () => {
      const v = Math.max(...all.map((c) => c.room?.version ?? 0));
      await Promise.all(all.map((c) => c.waitForRoom((r) => r.version >= v)));
    };

    await sync();
    for (let i = 0; i < 4; i += 1) {
      await turnClient().ok("game:bid", { value: 2 });
      await sync();
    }

    const leader = turnClient();
    const leaderCard = leader.room?.match?.you.hand[0] as Card;
    const other = all.find((c) => c !== leader) as TestClient;
    expect(await other.error("game:play", { card: other.room?.match?.you.hand[0] as Card })).toBe(
      "NOT_YOUR_TURN",
    );
    expect(await leader.error("game:play", { card: other.room?.match?.you.hand[0] as Card })).toBe(
      "CARD_NOT_IN_HAND",
    );
    await leader.ok("game:play", { card: leaderCard });
    expect(await leader.error("game:play", { card: leader.room?.match?.you.hand[0] as Card })).toBe(
      "NOT_YOUR_TURN",
    );
    expect(await leader.error("game:play", { card: leaderCard })).toBe("NOT_YOUR_TURN");

    // There is no client event that can declare a winner or set scores.
    const raw = host.socket as unknown as { emit(e: string, ...a: unknown[]): void };
    raw.emit("round::winner", { data: { winnerUsername: "alice", bidPoints: [] } });
    await server.settle();
    expect(host.room?.match?.seats.every((s) => s.score === 0 && s.tricksWon === 0)).toBe(true);
  });
});

describe("v1 finding: leave then disconnect deleted the room under the remaining player", () => {
  it.each(["member", "host"] as const)(
    "keeps the room for the remaining player when the %s leaves and then disconnects",
    async (who) => {
      const [host, member] = await players("host", "member");
      const code = await fillRoom(host, [member]);
      const [leaver, stayer] = who === "host" ? [host, member] : [member, host];

      await leaver.ok("room:leave", {});
      leaver.close();
      await stayer.waitForRoom((r) => r.members.length === 1);
      server.clock.advance(TIMING.disconnectGraceMs * 2);
      await server.settle();

      const room = server.app.rooms.get(code);
      expect(room?.members.has(stayer.playerId)).toBe(true);
      expect(room?.hostId).toBe(stayer.playerId);
      expect(await stayer.ok("chat:room", { text: "still here" })).toBeNull();
    },
  );
});

describe("v1 finding: a host who disconnected was never replaced", () => {
  it("migrates the host after the grace period; the new host gets join requests", async () => {
    const [host, member, guest] = await players("host", "member", "guest");
    const code = await fillRoom(host, [member]);

    host.close();
    await member.waitForRoom((r) => r.members.some((m) => !m.connected));
    server.clock.advance(TIMING.disconnectGraceMs);
    const room = await member.waitForRoom((r) => r.members.length === 1);
    expect(room.hostId).toBe(member.playerId);

    const outcome = await guest.ok("room:requestJoin", { code });
    if (outcome.status !== "pending") throw new Error("expected pending");
    await member.waitFor("room:joinRequest", (r) => r.requestId === outcome.requestId);
  });
});

describe("stale timers", () => {
  it("does nothing when a trick timer fires after its match was abandoned", async () => {
    const all = await players("alice", "bob", "carol", "dave");
    const [host, ...others] = all;
    const code = await fillRoom(host, others);
    await host.ok("match:start", {});
    const turnClient = () => {
      const m = host.room?.match;
      const id = m?.seats.find((s) => s.seat === m.turn)?.playerId;
      return all.find((c) => c.playerId === id) as TestClient;
    };
    const sync = async () => {
      const v = Math.max(...all.map((c) => c.room?.version ?? 0));
      await Promise.all(all.map((c) => c.waitForRoom((r) => r.version >= v)));
    };
    await sync();
    for (let i = 0; i < 4; i += 1) {
      await turnClient().ok("game:bid", { value: 1 });
      await sync();
    }
    for (let i = 0; i < 4; i += 1) {
      const p = turnClient();
      await p.ok("game:play", { card: p.room?.match?.you.hand[0] as Card });
      await sync();
    }
    expect(host.room?.match?.phase).toBe("trickComplete");

    // The reveal timer is now pending. Abandon the match before it fires.
    await (all[3] as TestClient).ok("room:leave", {});
    await host.waitForRoom((r) => r.match === null);
    const versionAfterAbandon = server.app.rooms.get(code)?.version;

    server.clock.advance(TIMING.handSummaryMs * 2);
    await server.settle();
    expect(server.app.rooms.get(code)).toMatchObject({
      status: "lobby",
      match: null,
      version: versionAfterAbandon,
    });
  });
});
