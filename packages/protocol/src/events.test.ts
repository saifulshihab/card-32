import type { EngineError } from "@card-32/engine";
import { describe, expect, expectTypeOf, it } from "vitest";
import { ackError, ackOk, ERROR_CODES, ERROR_MESSAGES, type ErrorCode } from "./errors";
import {
  type ClientEventInput,
  type ClientEventName,
  type ClientEventPayload,
  type ClientEventResults,
  clientEvents,
} from "./events";
import { CreateSessionRequestSchema } from "./http";
import { RATE_LIMITS } from "./limits";

const UUID = "0b7f4c2e-6a59-4d8e-9a1c-3f2b5e6d7c8a";

/** A valid payload for every client event. Typed so that adding an event forces adding a sample. */
const validPayloads: { [E in ClientEventName]: ClientEventPayload<E> } = {
  "session:rename": { nickname: "alice" },
  "session:end": {},
  "lobby:subscribe": {},
  "chat:global": { text: "hello" },
  "room:create": { settings: { handsPerMatch: 3 } },
  "room:requestJoin": { code: "abc234" },
  "room:cancelJoin": { requestId: UUID },
  "room:respondJoin": { requestId: UUID, accept: true },
  "room:updateSettings": { patch: { autoAcceptJoinRequests: true } },
  "room:kick": { playerId: UUID },
  "room:leave": {},
  "chat:room": { text: "gg" },
  "match:start": {},
  "game:bid": { value: 3 },
  "game:play": { card: 17 },
};

const eventNames = Object.keys(clientEvents) as ClientEventName[];

describe("clientEvents", () => {
  it.each(eventNames)("%s accepts a valid payload", (name) => {
    expect(clientEvents[name].input.safeParse(validPayloads[name]).success).toBe(true);
  });

  it.each(eventNames)("%s strips identity fields smuggled into the payload", (name) => {
    const smuggled = {
      playerId: "someone-else",
      socketId: "abc",
      room: { roomId: "X" },
      from: { nickname: "host" },
      // Last, so room:kick keeps its legitimate playerId.
      ...validPayloads[name],
    };
    const parsed = clientEvents[name].input.parse(smuggled) as Record<string, unknown>;
    if (name === "room:kick") expect(parsed["playerId"]).toBe(UUID);
    else expect(parsed).not.toHaveProperty("playerId");
    for (const key of ["socketId", "room", "from"]) expect(parsed).not.toHaveProperty(key);
  });

  it.each(eventNames)("%s rejects payloads that are not objects", (name) => {
    for (const payload of [null, undefined, "text", 42, []]) {
      expect(clientEvents[name].input.safeParse(payload).success).toBe(false);
    }
  });

  it("uses only rate-limit classes that have limits", () => {
    for (const name of eventNames) {
      expect(Object.keys(RATE_LIMITS)).toContain(clientEvents[name].rateLimit);
    }
  });

  it("puts both chat events in the chat rate-limit class", () => {
    expect(clientEvents["chat:global"].rateLimit).toBe("chat");
    expect(clientEvents["chat:room"].rateLimit).toBe("chat");
  });

  it("normalizes input for handlers", () => {
    expect(clientEvents["room:requestJoin"].input.parse({ code: " abc234" })).toEqual({
      code: "ABC234",
    });
  });

  it("has types that match the registry", () => {
    expectTypeOf<keyof ClientEventResults>().toEqualTypeOf<ClientEventName>();
    expectTypeOf<ClientEventInput<"game:play">>().toEqualTypeOf<{ card: number }>();
    expectTypeOf<ClientEventInput<"room:requestJoin">>().toEqualTypeOf<{ code: string }>();
  });
});

describe("errors", () => {
  it("has unique codes, each with a message", () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    for (const code of ERROR_CODES) expect(ERROR_MESSAGES[code]).toBeTruthy();
  });

  it("covers every engine error, so the server can pass them through", () => {
    expectTypeOf<EngineError>().toExtend<ErrorCode>();
  });

  it("builds acknowledgements", () => {
    expect(ackOk({ code: "ABC234" })).toEqual({ ok: true, data: { code: "ABC234" } });
    expect(ackError("NOT_HOST")).toEqual({
      ok: false,
      error: { code: "NOT_HOST", message: ERROR_MESSAGES.NOT_HOST },
    });
    expect(ackError("NOT_FOUND", "No room with that code.")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "No room with that code." },
    });
  });
});

describe("CreateSessionRequestSchema", () => {
  it("validates and trims the nickname", () => {
    expect(CreateSessionRequestSchema.parse({ nickname: " dave ", admin: true })).toEqual({
      nickname: "dave",
    });
    expect(CreateSessionRequestSchema.safeParse({ nickname: "x" }).success).toBe(false);
  });
});
