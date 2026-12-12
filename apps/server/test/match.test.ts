import type { Card } from "@card-32/engine";
import { TIMING } from "@card-32/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fillRoom, type TestClient, TestServer } from "./harness";

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start(7);
});
afterEach(async () => {
  await server.close();
});

async function fullRoom(settings = {}): Promise<{ host: TestClient; all: TestClient[] }> {
  const all = await Promise.all(["alice", "bob", "carol", "dave"].map((n) => server.connect(n)));
  const [host, ...others] = all as [TestClient, ...TestClient[]];
  await fillRoom(host, others);
  if (Object.keys(settings).length > 0) await host.ok("room:updateSettings", { patch: settings });
  await Promise.all(all.map((c) => c.waitForRoom((r) => r.members.length === 4)));
  return { host, all };
}

/** Waits until every client holds a view at least as new as the host's. */
async function synced(all: TestClient[]): Promise<void> {
  const version = Math.max(...all.map((c) => c.room?.version ?? 0));
  await Promise.all(all.map((c) => c.waitForRoom((r) => r.version >= version)));
}

/** The client whose turn it is, according to the host's view. */
function current(all: TestClient[]): TestClient {
  const match = all[0]?.room?.match;
  if (!match) throw new Error("no match");
  const playerId = match.seats.find((s) => s.seat === match.turn)?.playerId;
  const client = all.find((c) => c.playerId === playerId);
  if (!client) throw new Error("no client for current turn");
  return client;
}

/** No client can see a card that is still in another client's hand. */
function expectNoLeaks(all: TestClient[]): void {
  for (const viewer of all) {
    const view = viewer.room?.match;
    if (!view) continue;
    const visible = new Set<Card>([
      ...view.you.hand,
      ...view.playedThisHand,
      ...view.trick.plays.flatMap((p) => (p.card === null ? [] : [p.card])),
    ]);
    for (const other of all) {
      if (other === viewer) continue;
      for (const card of other.room?.match?.you.hand ?? []) {
        expect(
          visible.has(card),
          `${viewer.session.nickname} sees a card of ${other.session.nickname}`,
        ).toBe(false);
      }
    }
  }
}

/** Plays the whole match through the socket API, advancing timers as the server pauses. */
async function playMatch(all: TestClient[]): Promise<number> {
  let steps = 0;
  for (;;) {
    await synced(all);
    expectNoLeaks(all);
    const host = all[0] as TestClient;
    const match = host.room?.match;
    if (!match || match.phase === "matchComplete") return steps;
    const before = host.room?.version ?? 0;

    if (match.phase === "trickComplete") {
      server.clock.advance(all[0]?.room?.settings.revealDelayMs ?? 0);
    } else if (match.phase === "handComplete") {
      server.clock.advance(TIMING.handSummaryMs);
    } else {
      const player = current(all);
      const hand = player.room?.match?.you.hand ?? [];
      if (match.phase === "bidding") await player.ok("game:bid", { value: 2 });
      else await player.ok("game:play", { card: hand[0] as Card });
    }
    // Every step, including a timer firing, must produce a newer room view.
    await host.waitForRoom((r) => r.version > before);
    steps += 1;
    if (steps > 1000) throw new Error("match did not finish");
  }
}

describe("starting a match", () => {
  it("needs the host and 4 connected players", async () => {
    const [alice, bob] = await Promise.all([server.connect("alice"), server.connect("bob")]);
    await fillRoom(alice, [bob]);
    expect(await bob.error("match:start", {})).toBe("NOT_HOST");
    expect(await alice.error("match:start", {})).toBe("PLAYERS_NOT_READY");
    expect(await alice.error("game:bid", { value: 2 })).toBe("WRONG_PHASE");
  });

  it("refuses to start while a member is disconnected", async () => {
    const { host, all } = await fullRoom();
    all[3]?.close();
    await host.waitForRoom((r) => r.members.some((m) => !m.connected));
    expect(await host.error("match:start", {})).toBe("PLAYERS_NOT_READY");
  });

  it("deals each player their own 8 cards and starts bidding", async () => {
    const { host, all } = await fullRoom();
    await host.ok("match:start", {});
    await synced(all);

    const hands = all.map((c) => c.room?.match?.you.hand ?? []);
    expect(hands.every((h) => h.length === 8)).toBe(true);
    expect(new Set(hands.flat()).size).toBe(32);
    for (const client of all) {
      expect(client.room).toMatchObject({ status: "playing", match: { phase: "bidding" } });
      expect(client.room?.match?.seats.map((s) => s.cardCount)).toEqual([8, 8, 8, 8]);
    }
    expectNoLeaks(all);
  });
});

describe("playing", () => {
  it("plays a whole match to the end through the socket API", async () => {
    const { host, all } = await fullRoom({ handsPerMatch: 2, revealDelayMs: 1000 });
    await host.ok("match:start", {});

    // 2 hands × (4 bids + 32 plays + 8 trick pauses + 1 hand pause)
    expect(await playMatch(all)).toBe(90);

    for (const client of all) {
      const room = client.room;
      expect(room?.status).toBe("lobby");
      expect(room?.match?.phase).toBe("matchComplete");
      expect(room?.match?.handNumber).toBe(2);
      expect(room?.match?.standings).toHaveLength(4);
    }
    await host.waitFor("room:notice", (n) => n.text.startsWith("Match over:"));
  });

  it("enforces turn order, card ownership and phase", async () => {
    const { host, all } = await fullRoom();
    await host.ok("match:start", {});
    await synced(all);

    const notTurn = all.find((c) => c !== current(all));
    expect(await notTurn?.error("game:bid", { value: 2 })).toBe("NOT_YOUR_TURN");
    for (let i = 0; i < 4; i += 1) {
      await current(all).ok("game:bid", { value: 2 });
      await synced(all);
    }

    const leader = current(all);
    const someoneElse = all.find((c) => c !== leader);
    const theirCard = someoneElse?.room?.match?.you.hand[0] as Card;
    expect(await leader.error("game:play", { card: theirCard })).toBe("CARD_NOT_IN_HAND");

    for (let i = 0; i < 4; i += 1) {
      const player = current(all);
      await player.ok("game:play", { card: player.room?.match?.you.hand[0] as Card });
      await synced(all);
    }
    expect(host.room?.match?.phase).toBe("trickComplete");
    const next = current(all);
    expect(await next.error("game:play", { card: next.room?.match?.you.hand[0] as Card })).toBe(
      "WRONG_PHASE",
    );

    server.clock.advance(host.room?.settings.revealDelayMs ?? 0);
    await host.waitForRoom((r) => r.match?.phase === "playing");
  });

  it("locks the room during a match", async () => {
    const { host, all } = await fullRoom();
    await host.ok("match:start", {});
    expect(await host.error("room:updateSettings", { patch: { listed: false } })).toBe(
      "ROOM_IN_MATCH",
    );
    expect(await host.error("room:kick", { playerId: all[1]?.playerId as string })).toBe(
      "ROOM_IN_MATCH",
    );
    expect(await host.error("match:start", {})).toBe("ROOM_IN_MATCH");
  });

  it("waits for a disconnected player and resumes with the same hand", async () => {
    const { host, all } = await fullRoom();
    await host.ok("match:start", {});
    await synced(all);

    const player = current(all);
    const hand = player.room?.match?.you.hand;
    player.close();
    await host.waitForRoom((r) => r.members.some((m) => !m.connected));

    const back = await server.connectWith(player.session);
    const room = await back.waitForRoom((r) => r.match !== null);
    expect(room.match?.you.hand).toEqual(hand);
    expect(room.match?.phase).toBe("bidding");
    await back.ok("game:bid", { value: 3 });
  });

  it("abandons the match when a player leaves", async () => {
    const { host, all } = await fullRoom();
    await host.ok("match:start", {});
    await all[2]?.ok("room:leave", {});

    const room = await host.waitForRoom((r) => r.members.length === 3);
    expect(room).toMatchObject({ status: "lobby", match: null });
    await host.waitFor("room:notice", (n) => n.text.includes("abandoned"));
  });

  it("clears a finished match when a new player takes a free seat", async () => {
    const { host, all } = await fullRoom({ handsPerMatch: 1, revealDelayMs: 1000 });
    await host.ok("match:start", {});
    await playMatch(all);

    await all[3]?.ok("room:leave", {});
    const newcomer = await server.connect("erin");
    const outcome = await newcomer.ok("room:requestJoin", { code: host.room?.code as string });
    if (outcome.status !== "pending") throw new Error("expected pending");
    await host.waitFor("room:joinRequest");
    await host.ok("room:respondJoin", { requestId: outcome.requestId, accept: true });

    const room = await host.waitForRoom((r) => r.members.length === 4);
    expect(room.match).toBeNull();
  });
});
