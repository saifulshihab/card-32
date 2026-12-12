// The socket protocol. See docs/ARCHITECTURE.md §7.
import { z } from "zod";
import type { Ack } from "./errors";
import {
  BidSchema,
  CardSchema,
  ChatTextSchema,
  EmptySchema,
  NicknameSchema,
  PlayerIdSchema,
  RequestIdSchema,
  RoomCodeSchema,
  type RoomSettings,
  RoomSettingsPatchSchema,
} from "./schemas";
import type {
  ChatMessage,
  ChatScope,
  JoinRequestNotice,
  JoinRequestOutcome,
  JoinResultStatus,
  NoticeKind,
  RemovedReason,
  RoomSummary,
  RoomView,
  SessionInfo,
} from "./views";

export type RateLimitClass = "chat" | "action";

interface ClientEventDefinition {
  readonly input: z.ZodType;
  readonly rateLimit: RateLimitClass;
}

/**
 * Every event a client may send, with the schema its payload must pass and its rate-limit class.
 * The server registers handlers from this table, so an event cannot exist without validation.
 */
export const clientEvents = {
  "session:rename": {
    input: z.object({ nickname: NicknameSchema }),
    rateLimit: "action",
  },
  /** Signs out: the session and its token stop working. Not while in a room. */
  "session:end": { input: EmptySchema, rateLimit: "action" },
  "lobby:subscribe": { input: EmptySchema, rateLimit: "action" },
  "chat:global": { input: z.object({ text: ChatTextSchema }), rateLimit: "chat" },

  "room:create": {
    input: z.object({ settings: RoomSettingsPatchSchema.optional() }),
    rateLimit: "action",
  },
  "room:requestJoin": { input: z.object({ code: RoomCodeSchema }), rateLimit: "action" },
  "room:cancelJoin": { input: z.object({ requestId: RequestIdSchema }), rateLimit: "action" },
  "room:respondJoin": {
    input: z.object({ requestId: RequestIdSchema, accept: z.boolean() }),
    rateLimit: "action",
  },
  "room:updateSettings": {
    input: z.object({ patch: RoomSettingsPatchSchema }),
    rateLimit: "action",
  },
  "room:kick": { input: z.object({ playerId: PlayerIdSchema }), rateLimit: "action" },
  "room:leave": { input: EmptySchema, rateLimit: "action" },
  "chat:room": { input: z.object({ text: ChatTextSchema }), rateLimit: "chat" },

  "match:start": { input: EmptySchema, rateLimit: "action" },
  "game:bid": { input: z.object({ value: BidSchema }), rateLimit: "action" },
  "game:play": { input: z.object({ card: CardSchema }), rateLimit: "action" },
} as const satisfies Record<string, ClientEventDefinition>;

export type ClientEventName = keyof typeof clientEvents;

/** What a client sends (before parsing; e.g. a room code may be lower case). */
export type ClientEventPayload<E extends ClientEventName> = z.input<
  (typeof clientEvents)[E]["input"]
>;

/** What a handler receives (after parsing). */
export type ClientEventInput<E extends ClientEventName> = z.output<
  (typeof clientEvents)[E]["input"]
>;

/** The `data` of a successful acknowledgement, per event. `null` means nothing to return. */
export interface ClientEventResults {
  "session:rename": { readonly nickname: string };
  "session:end": null;
  "lobby:subscribe": readonly RoomSummary[];
  "chat:global": null;
  "room:create": { readonly code: string };
  "room:requestJoin": JoinRequestOutcome;
  "room:cancelJoin": null;
  "room:respondJoin": null;
  "room:updateSettings": RoomSettings;
  "room:kick": null;
  "room:leave": null;
  "chat:room": null;
  "match:start": null;
  "game:bid": null;
  "game:play": null;
}

/** Socket.IO generic for client→server events. */
export type ClientToServerEvents = {
  [E in ClientEventName]: (
    payload: ClientEventPayload<E>,
    ack: (response: Ack<ClientEventResults[E]>) => void,
  ) => void;
};

/** Socket.IO generic for server→client events. */
export interface ServerToClientEvents {
  "session:ready": (session: SessionInfo) => void;
  "session:replaced": () => void;
  "lobby:rooms": (rooms: readonly RoomSummary[]) => void;
  "chat:history": (history: {
    readonly scope: ChatScope;
    readonly messages: readonly ChatMessage[];
  }) => void;
  "chat:message": (message: ChatMessage) => void;
  "room:state": (room: RoomView) => void;
  "room:joinRequest": (request: JoinRequestNotice) => void;
  "room:joinRequestResolved": (resolved: { readonly requestId: string }) => void;
  "room:joinResult": (result: { readonly code: string; readonly status: JoinResultStatus }) => void;
  "room:removed": (removed: { readonly code: string; readonly reason: RemovedReason }) => void;
  "room:notice": (notice: { readonly kind: NoticeKind; readonly text: string }) => void;
  "server:shutdown": () => void;
}
