import { SESSION_CREATE_PER_MINUTE } from "@card-32/protocol";
import { io } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEST_ORIGIN, TestServer } from "./harness";

let server: TestServer;
beforeEach(async () => {
  server = await TestServer.start();
});
afterEach(async () => {
  await server.close();
});

const post = (body: unknown) =>
  fetch(`${server.url}/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

/** Resolves with the connect_error message, or "connected". */
const connectOutcome = (auth: object) =>
  new Promise<string>((resolve) => {
    const socket = io(server.url, { auth, transports: ["websocket"], reconnection: false });
    socket.on("connect", () => {
      socket.disconnect();
      resolve("connected");
    });
    socket.on("connect_error", (error) => {
      socket.disconnect();
      resolve(error.message);
    });
  });

describe("HTTP", () => {
  it("reports health", async () => {
    const response = await fetch(`${server.url}/healthz`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("creates a session with a trimmed nickname", async () => {
    const response = await post({ nickname: "  alice ", isAdmin: true });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toEqual({
      token: expect.any(String),
      playerId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      nickname: "alice",
    });
  });

  it("rejects an invalid nickname with a readable error", async () => {
    const response = await post({ nickname: "<b>" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "BAD_REQUEST", message: "Nickname can only use letters, numbers and _" },
    });
  });

  it("rate-limits session creation per IP", async () => {
    const statuses: number[] = [];
    for (let i = 0; i <= SESSION_CREATE_PER_MINUTE; i += 1) {
      statuses.push((await post({ nickname: `player${i}` })).status);
    }
    expect(statuses.slice(0, SESSION_CREATE_PER_MINUTE).every((s) => s === 201)).toBe(true);
    const last = await post({ nickname: "onetoomany" });
    expect(last.status).toBe(429);
    expect(await last.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("allows only the configured origin", async () => {
    const allowed = await fetch(`${server.url}/healthz`, { headers: { origin: TEST_ORIGIN } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(TEST_ORIGIN);
    const other = await fetch(`${server.url}/healthz`, {
      headers: { origin: "https://evil.example" },
    });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("socket authentication", () => {
  it.each([
    ["no token", {}],
    ["an unknown token", { token: "not-a-real-token" }],
    ["a non-string token", { token: 12345 }],
  ])("refuses a connection with %s", async (_, auth) => {
    expect(await connectOutcome(auth)).toBe("UNAUTHENTICATED");
  });

  it("identifies the player from the token and reports the session", async () => {
    const alice = await server.connect("alice");
    expect(alice.all("session:ready")).toEqual([
      { playerId: alice.playerId, nickname: "alice", roomCode: null },
    ]);
  });

  it("replaces an older socket for the same session", async () => {
    const first = await server.connect("alice");
    const second = await server.connectWith(first.session);

    await first.waitFor("session:replaced");
    await new Promise<void>((resolve) => {
      if (first.socket.disconnected) resolve();
      else first.socket.on("disconnect", () => resolve());
    });
    expect(second.socket.connected).toBe(true);
    expect(server.app.sessions.get(first.playerId)?.socketId).toBe(second.socket.id);
  });

  it("can rename the session while not in a room", async () => {
    const alice = await server.connect("alice");
    expect(await alice.ok("session:rename", { nickname: "alicia" })).toEqual({
      nickname: "alicia",
    });
    await alice.ok("room:create", {});
    expect(await alice.error("session:rename", { nickname: "ally" })).toBe("ALREADY_IN_ROOM");
  });

  it("signs out: the token stops working at once", async () => {
    const alice = await server.connect("alice");
    expect(await alice.ok("session:end", {})).toBeNull();
    expect(server.app.sessions.get(alice.playerId)).toBeNull();
    expect(await connectOutcome({ token: alice.session.token })).toBe("UNAUTHENTICATED");
  });

  it("withdraws a waiting join request when signing out", async () => {
    const host = await server.connect("hana");
    const guest = await server.connect("gus");
    const { code } = await host.ok("room:create", {});
    await guest.ok("room:requestJoin", { code });
    await host.waitFor("room:joinRequest");

    await guest.ok("session:end", {});
    await host.waitFor("room:joinRequestResolved");
  });

  it("won't sign out a player who is in a room", async () => {
    const alice = await server.connect("alice");
    await alice.ok("room:create", {});
    expect(await alice.error("session:end", {})).toBe("ALREADY_IN_ROOM");
    expect(server.app.sessions.get(alice.playerId)).not.toBeNull();
  });
});

describe("handler pipeline", () => {
  it("rejects malformed payloads with BAD_REQUEST and the schema's message", async () => {
    const alice = await server.connect("alice");
    const ack = await alice.request("room:requestJoin", { code: "nope" });
    expect(ack).toEqual({
      ok: false,
      error: { code: "BAD_REQUEST", message: "Room code must be 6 characters" },
    });
    expect(await alice.error("game:bid", "eight" as never)).toBe("BAD_REQUEST");
  });

  it("rate-limits chat per session", async () => {
    const alice = await server.connect("alice");
    await alice.ok("lobby:subscribe", {});
    const codes: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const ack = await alice.request("chat:global", { text: `msg ${i}` });
      codes.push(ack.ok ? "ok" : ack.error.code);
    }
    expect(codes).toEqual(["ok", "ok", "ok", "ok", "ok", "RATE_LIMITED"]);
    server.clock.advance(5_000);
    expect((await alice.request("chat:global", { text: "later" })).ok).toBe(true);
  });

  it("ignores events sent without an acknowledgement callback", async () => {
    const alice = await server.connect("alice");
    (alice.socket as unknown as { emit(e: string, p: unknown): void }).emit("room:create", {});
    await server.settle();
    expect(server.app.rooms.size).toBe(0);
  });
});
