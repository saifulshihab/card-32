import type { ChatMessage } from "@card-32/protocol";
import { describe, expect, it } from "vitest";
import { roomView } from "../test/fixtures";
import {
  CHAT_KEEP,
  type GameState,
  initialState,
  leaveRoom,
  receiveChat,
  receiveJoinRequest,
  receiveRoom,
  resolveJoinRequest,
} from "./gameStore";

const withSession: GameState = {
  ...initialState,
  session: { playerId: "p-alice", nickname: "alice", roomCode: null },
};

const message = (id: string, scope: "global" | "room" = "room"): ChatMessage => ({
  id,
  scope,
  from: { playerId: "p-bob", nickname: "bob" },
  text: `message ${id}`,
  sentAt: "2026-12-06T12:00:00.000Z",
});

describe("receiveRoom", () => {
  it("stores the room, records the room on the session and clears a pending request", () => {
    const state = {
      ...withSession,
      outgoingJoin: { code: "ABC234", requestId: "r", expiresAt: "" },
    };
    const next = receiveRoom(state, roomView("p-alice"));
    expect(next.room?.code).toBe("ABC234");
    expect(next.session?.roomCode).toBe("ABC234");
    expect(next.outgoingJoin).toBeNull();
  });

  it("ignores a view older than the one held", () => {
    const newer = { ...roomView("p-alice"), version: 5 };
    const state = { ...withSession, room: newer };
    expect(receiveRoom(state, { ...newer, version: 4 })).toEqual({});
    expect(receiveRoom(state, { ...newer, version: 6 }).room?.version).toBe(6);
  });

  it("clears room chat and join requests when entering a different room", () => {
    const state: GameState = {
      ...withSession,
      room: { ...roomView("p-alice"), code: "OLD234" },
      chat: { global: [message("g", "global")], room: [message("1")] },
      joinRequests: [{ requestId: "r", nickname: "erin", expiresAt: "" }],
    };
    const next = receiveRoom(state, roomView("p-alice"));
    expect(next.chat).toEqual({ global: state.chat.global, room: [] });
    expect(next.joinRequests).toEqual([]);
  });

  it("drops join requests when this player is no longer host", () => {
    const state: GameState = {
      ...withSession,
      room: roomView("p-alice"),
      joinRequests: [{ requestId: "r", nickname: "erin", expiresAt: "" }],
    };
    const next = receiveRoom(state, { ...roomView("p-alice", { host: "p-bob" }), version: 2 });
    expect(next.joinRequests).toEqual([]);
  });
});

describe("leaveRoom", () => {
  it("forgets the room and its chat", () => {
    const state: GameState = {
      ...withSession,
      session: { playerId: "p-alice", nickname: "alice", roomCode: "ABC234" },
      room: roomView("p-alice"),
      chat: { global: [], room: [message("1")] },
    };
    const next = leaveRoom(state);
    expect(next.room).toBeNull();
    expect(next.session?.roomCode).toBeNull();
    expect(next.chat?.room).toEqual([]);
  });
});

describe("chat and join requests", () => {
  it("keeps only the latest messages per scope", () => {
    let state: GameState = initialState;
    for (let i = 0; i < CHAT_KEEP + 5; i += 1)
      state = { ...state, ...receiveChat(state, message(String(i))) };
    expect(state.chat.room).toHaveLength(CHAT_KEEP);
    expect(state.chat.room[0]?.id).toBe("5");
    expect(state.chat.global).toEqual([]);
  });

  it("adds a join request once and removes it when resolved", () => {
    const request = { requestId: "r1", nickname: "erin", expiresAt: "" };
    let state: GameState = { ...initialState, ...receiveJoinRequest(initialState, request) };
    state = { ...state, ...receiveJoinRequest(state, request) };
    expect(state.joinRequests).toHaveLength(1);
    expect(resolveJoinRequest(state, "r1").joinRequests).toEqual([]);
  });
});
