import { DEFAULT_ROOM_SETTINGS, ROOM_CODE, TIMING } from "@card-32/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fillRoom, type TestClient, TestServer } from "./harness";

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start();
});
afterEach(async () => {
  await server.close();
});

/** Connects one client per name; the result has one entry per name, in order. */
async function players<const Names extends readonly string[]>(
  ...names: Names
): Promise<{ [K in keyof Names]: TestClient }> {
  return (await Promise.all(names.map((name) => server.connect(name)))) as {
    [K in keyof Names]: TestClient;
  };
}

/** Requests to join and returns the request ID, after the host has been told. */
async function request(player: TestClient, host: TestClient, code: string): Promise<string> {
  const outcome = await player.ok("room:requestJoin", { code });
  if (outcome.status !== "pending") throw new Error("expected pending");
  await host.waitFor("room:joinRequest", (r) => r.requestId === outcome.requestId);
  return outcome.requestId;
}

describe("creating a room", () => {
  it("makes the creator host at seat 0 with default settings", async () => {
    const [alice] = await players("alice");
    const { code } = await alice.ok("room:create", {});

    expect(code).toMatch(new RegExp(`^[${ROOM_CODE.alphabet}]{${ROOM_CODE.length}}$`));
    expect(alice.room).toMatchObject({
      code,
      status: "lobby",
      hostId: alice.playerId,
      youAreHost: true,
      settings: DEFAULT_ROOM_SETTINGS,
      members: [{ playerId: alice.playerId, nickname: "alice", seat: 0, connected: true }],
      match: null,
    });
    expect(server.app.sessions.get(alice.playerId)?.roomCode).toBe(code);
  });

  it("applies settings given at creation", async () => {
    const [alice] = await players("alice");
    await alice.ok("room:create", { settings: { handsPerMatch: 2, listed: false } });
    expect(alice.room?.settings).toEqual({
      ...DEFAULT_ROOM_SETTINGS,
      handsPerMatch: 2,
      listed: false,
    });
  });

  it("refuses a second room for the same player", async () => {
    const [alice] = await players("alice");
    await alice.ok("room:create", {});
    expect(await alice.error("room:create", {})).toBe("ALREADY_IN_ROOM");
  });
});

describe("rooms list", () => {
  it("lists listed rooms without player IDs and updates subscribers", async () => {
    const [alice, bob, watcher] = await players("alice", "bob", "watcher");
    expect(await watcher.ok("lobby:subscribe", {})).toEqual([]);

    const { code } = await alice.ok("room:create", {});
    const list = await watcher.waitFor("lobby:rooms", (rooms) => rooms.length === 1);
    expect(list).toEqual([
      { code, hostNickname: "alice", playerCount: 1, status: "lobby", autoAccept: false },
    ]);
    expect(JSON.stringify(list)).not.toContain(alice.playerId);

    await bob.ok("room:create", { settings: { listed: false } });
    server.clock.advance(TIMING.lobbyBroadcastIntervalMs);
    await server.settle();
    expect(watcher.all("lobby:rooms").at(-1)).toHaveLength(1);
  });
});

describe("joining by request", () => {
  it("lets the host accept a request", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});

    const outcome = await bob.ok("room:requestJoin", { code: code.toLowerCase() });
    expect(outcome).toEqual({
      status: "pending",
      requestId: expect.any(String),
      expiresAt: expect.any(String),
    });
    const notice = await alice.waitFor("room:joinRequest");
    expect(notice).toMatchObject({ nickname: "bob" });

    await alice.ok("room:respondJoin", { requestId: notice.requestId, accept: true });
    expect(await bob.waitFor("room:joinResult")).toEqual({ code, status: "accepted" });
    const room = await bob.waitForRoom((r) => r.members.length === 2);
    expect(room.members.map((m) => [m.nickname, m.seat])).toEqual([
      ["alice", 0],
      ["bob", 1],
    ]);
    expect(room.youAreHost).toBe(false);
    await alice.waitFor("room:notice", (n) => n.text === "bob joined.");
    await alice.waitFor("room:joinRequestResolved", (r) => r.requestId === notice.requestId);
  });

  it("lets the host reject a request", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});
    const requestId = await request(bob, alice, code);

    await alice.ok("room:respondJoin", { requestId, accept: false });
    expect(await bob.waitFor("room:joinResult")).toEqual({ code, status: "rejected" });
    expect(alice.room?.members).toHaveLength(1);
    expect(server.app.sessions.get(bob.playerId)?.pendingJoin).toBeNull();
  });

  it("expires a request that is not answered in time", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});
    const requestId = await request(bob, alice, code);

    server.clock.advance(TIMING.joinRequestTtlMs);
    expect(await bob.waitFor("room:joinResult")).toEqual({ code, status: "expired" });
    await alice.waitFor("room:joinRequestResolved", (r) => r.requestId === requestId);
    expect(await alice.error("room:respondJoin", { requestId, accept: true })).toBe("NOT_FOUND");
  });

  it("lets the requester cancel, and allows only one pending request", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});
    const requestId = await request(bob, alice, code);

    expect(await bob.error("room:requestJoin", { code })).toBe("REQUEST_PENDING");
    expect(await bob.error("room:create", {})).toBe("REQUEST_PENDING");
    await bob.ok("room:cancelJoin", { requestId });
    await alice.waitFor("room:joinRequestResolved", (r) => r.requestId === requestId);
    expect(await bob.error("room:cancelJoin", { requestId })).toBe("NOT_FOUND");
  });

  it("drops a pending request when the requester disconnects", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});
    const requestId = await request(bob, alice, code);

    bob.close();
    await alice.waitFor("room:joinRequestResolved", (r) => r.requestId === requestId);
  });

  it("seats immediately when auto-accept is on", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", { settings: { autoAcceptJoinRequests: true } });

    expect(await bob.ok("room:requestJoin", { code })).toEqual({ status: "joined", code });
    expect(bob.room?.members).toHaveLength(2);
  });

  it.each([
    ["an unknown code", "NOT_FOUND"],
    ["a taken nickname (any case)", "NAME_TAKEN"],
  ])("refuses %s", async (_, expected) => {
    const [alice] = await players("alice");
    const imposter = await server.connect("ALICE");
    const { code } = await alice.ok("room:create", {});
    const target = expected === "NOT_FOUND" ? "ZZZZZZ" : code;
    expect(await imposter.error("room:requestJoin", { code: target })).toBe(expected);
  });

  it("refuses requests to a full room and rejects the pending ones when it fills", async () => {
    const [alice, bob, carol, dave, erin] = await players("alice", "bob", "carol", "dave", "erin");
    const code = await fillRoom(alice, [bob, carol]);
    const daveRequest = await request(dave, alice, code);
    const erinRequest = await request(erin, alice, code);

    await alice.ok("room:respondJoin", { requestId: daveRequest, accept: true });
    expect(await erin.waitFor("room:joinResult")).toEqual({ code, status: "rejected" });
    expect(await alice.error("room:respondJoin", { requestId: erinRequest, accept: true })).toBe(
      "NOT_FOUND",
    );

    const late = await server.connect("frank");
    expect(await late.error("room:requestJoin", { code })).toBe("ROOM_FULL");
  });
});

describe("host actions", () => {
  it("lets only the host change settings, and only in the lobby", async () => {
    const [alice, bob] = await players("alice", "bob");
    await fillRoom(alice, [bob]);

    expect(await bob.error("room:updateSettings", { patch: { listed: false } })).toBe("NOT_HOST");
    expect(await alice.ok("room:updateSettings", { patch: { revealDelayMs: 3000 } })).toMatchObject(
      {
        revealDelayMs: 3000,
      },
    );
    await bob.waitForRoom((r) => r.settings.revealDelayMs === 3000);
  });

  it("lets the host kick a member", async () => {
    const [alice, bob] = await players("alice", "bob");
    const code = await fillRoom(alice, [bob]);

    expect(await bob.error("room:kick", { playerId: alice.playerId })).toBe("NOT_HOST");
    expect(await alice.error("room:kick", { playerId: alice.playerId })).toBe("BAD_REQUEST");
    await alice.ok("room:kick", { playerId: bob.playerId });

    expect(await bob.waitFor("room:removed")).toEqual({ code, reason: "kicked" });
    expect(alice.room?.members).toHaveLength(1);
    expect(server.app.sessions.get(bob.playerId)?.roomCode).toBeNull();
  });
});

describe("leaving", () => {
  it("moves the host to the next seat clockwise, who then receives join requests", async () => {
    const [alice, bob, carol, dave] = await players("alice", "bob", "carol", "dave");
    const code = await fillRoom(alice, [bob, carol]);

    await alice.ok("room:leave", {});
    const room = await bob.waitForRoom((r) => r.members.length === 2);
    expect(room.hostId).toBe(bob.playerId);
    expect(room.youAreHost).toBe(true);
    await carol.waitFor("room:notice", (n) => n.text === "bob is now the host.");

    await request(dave, bob, code);
  });

  it("deletes the room when the last member leaves", async () => {
    const [alice] = await players("alice");
    await alice.ok("room:create", {});
    await alice.ok("room:leave", {});
    expect(server.app.rooms.size).toBe(0);
    expect(await alice.error("room:leave", {})).toBe("NOT_IN_ROOM");
  });
});

describe("disconnecting", () => {
  it("keeps the seat during the grace period and restores it on reconnect", async () => {
    const [alice, bob] = await players("alice", "bob");
    const code = await fillRoom(alice, [bob]);

    bob.close();
    await alice.waitForRoom((r) => r.members.some((m) => m.nickname === "bob" && !m.connected));

    server.clock.advance(TIMING.disconnectGraceMs - 1);
    const bobAgain = await server.connectWith(bob.session);
    expect(bobAgain.all("session:ready")[0]?.roomCode).toBe(code);
    const room = await bobAgain.waitForRoom((r) => r.members.every((m) => m.connected));
    expect(room.members).toHaveLength(2);
    await alice.waitFor("room:notice", (n) => n.text === "bob is back.");

    server.clock.advance(10);
    await server.settle();
    expect(alice.room?.members).toHaveLength(2);
  });

  it("removes a member who does not come back in time", async () => {
    const [alice, bob] = await players("alice", "bob");
    await fillRoom(alice, [bob]);

    bob.close();
    await alice.waitForRoom((r) => r.members.some((m) => !m.connected));
    server.clock.advance(TIMING.disconnectGraceMs);

    await alice.waitForRoom((r) => r.members.length === 1);
    await alice.waitFor("room:notice", (n) => n.text === "bob did not reconnect in time.");
    expect(server.app.sessions.get(bob.playerId)?.roomCode).toBeNull();
  });
});

describe("chat", () => {
  it("delivers room chat to members, with the sender taken from the session", async () => {
    const [alice, bob, outsider] = await players("alice", "bob", "outsider");
    await fillRoom(alice, [bob]);

    await bob.ok("chat:room", { text: "  good luck  " });
    const message = await alice.waitFor("chat:message");
    expect(message).toMatchObject({
      scope: "room",
      from: { playerId: bob.playerId, nickname: "bob" },
      text: "good luck",
    });
    expect(await outsider.error("chat:room", { text: "hi" })).toBe("NOT_IN_ROOM");
  });

  it("sends room chat history to someone who joins later", async () => {
    const [alice, bob] = await players("alice", "bob");
    const { code } = await alice.ok("room:create", {});
    await alice.ok("chat:room", { text: "anyone?" });
    const requestId = await request(bob, alice, code);
    await alice.ok("room:respondJoin", { requestId, accept: true });

    const history = await bob.waitFor("chat:history", (h) => h.scope === "room");
    expect(history.messages.map((m) => m.text)).toEqual(["anyone?"]);
  });

  it("delivers global chat to lobby subscribers and replays history", async () => {
    const [alice, bob] = await players("alice", "bob");
    await alice.ok("lobby:subscribe", {});
    await alice.ok("chat:global", { text: "hello all" });

    await bob.ok("lobby:subscribe", {});
    const history = await bob.waitFor("chat:history", (h) => h.scope === "global");
    expect(history.messages.map((m) => [m.from.nickname, m.text])).toEqual([
      ["alice", "hello all"],
    ]);
  });
});
