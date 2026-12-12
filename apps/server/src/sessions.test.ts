import { describe, expect, it, vi } from "vitest";
import { ManualClock } from "../test/manualClock";
import { SESSION_IDLE_TTL_MS, SessionStore } from "./sessions";

describe("SessionStore", () => {
  it("creates a session with a random token and keeps only its hash", () => {
    const store = new SessionStore(new ManualClock());
    const a = store.create("alice");
    const b = store.create("bob");

    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.session.playerId).not.toBe(b.session.playerId);
    expect(a.session.tokenHash).not.toContain(a.token);
    expect(JSON.stringify(a.session)).not.toContain(a.token);
    expect(a.session).toMatchObject({ nickname: "alice", roomCode: null, socketId: null });
  });

  it("finds a session by token and by player ID", () => {
    const store = new SessionStore(new ManualClock());
    const { session, token } = store.create("alice");
    expect(store.findByToken(token)).toBe(session);
    expect(store.get(session.playerId)).toBe(session);
  });

  it.each([undefined, null, 42, "", "not-a-token", "x".repeat(500)])(
    "returns null for token %j",
    (token) => {
      const store = new SessionStore(new ManualClock());
      store.create("alice");
      expect(store.findByToken(token)).toBeNull();
    },
  );

  it("expires only idle sessions past the TTL, on the sweep timer", () => {
    const clock = new ManualClock();
    const onExpire = vi.fn();
    const store = new SessionStore(clock, onExpire);
    const idle = store.create("idle");
    const connected = store.create("online");
    connected.session.socketId = "socket-1";
    const inRoom = store.create("player");
    inRoom.session.roomCode = "ABC234";
    const waiting = store.create("waiting");
    waiting.session.pendingJoin = { code: "ABC234", requestId: "r" };

    store.startSweeping();
    clock.advance(SESSION_IDLE_TTL_MS - 60_000);
    expect(store.size).toBe(4);

    clock.advance(60_000);
    expect(store.size).toBe(3);
    expect(store.findByToken(idle.token)).toBeNull();
    expect(onExpire).toHaveBeenCalledWith(idle.session);

    store.stop();
    expect(clock.pendingTimers).toBe(0);
  });
});
