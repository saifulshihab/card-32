// Rooms, membership, join requests, host rules and match orchestration.
// See docs/ARCHITECTURE.md §6.2–§6.6. Every public method that changes a room checks its
// guards first and throws AppError before touching any state.
import { randomUUID } from "node:crypto";
import {
  type Action,
  advance,
  apply,
  createMatch,
  type MatchState,
  type PlayerId,
  type Rng,
  standings,
} from "@card-32/engine";
import {
  DEFAULT_ROOM_SETTINGS,
  type JoinRequestOutcome,
  type NoticeKind,
  ROOM_CODE,
  type RoomSettings,
  type RoomSettingsPatch,
  type RoomSummary,
  TIMING,
} from "@card-32/protocol";
import { ChatLog, createChatMessage } from "../chat";
import type { Cancel, Clock } from "../clock";
import { AppError } from "../errors";
import type { Logger, Notifier } from "../notifier";
import type { Session, SessionStore } from "../sessions";
import {
  buildJoinRequestNotice,
  buildRoomView,
  buildSummary,
  type JoinRequest,
  lowestFreeSeat,
  type Member,
  membersBySeat,
  nextMemberClockwise,
  type Room,
} from "./room";

const MAX_PLAYERS = 4;

export type RemovalReason = "left" | "kicked" | "timeout";

export interface RoomServiceDeps {
  readonly clock: Clock;
  readonly rng: Rng;
  readonly sessions: SessionStore;
  readonly notifier: Notifier;
  readonly log: Logger;
  /** Called whenever the public rooms list may have changed. */
  readonly onListChanged: () => void;
}

const applyPatch = (settings: RoomSettings, patch: RoomSettingsPatch = {}): RoomSettings => ({
  listed: patch.listed ?? settings.listed,
  autoAcceptJoinRequests: patch.autoAcceptJoinRequests ?? settings.autoAcceptJoinRequests,
  revealDelayMs: patch.revealDelayMs ?? settings.revealDelayMs,
  handsPerMatch: patch.handsPerMatch ?? settings.handsPerMatch,
});

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export class RoomService {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly deps: RoomServiceDeps) {}

  // ─── Queries ──────────────────────────────────────────────────────────────────────────

  get(code: string): Room | null {
    return this.rooms.get(code) ?? null;
  }

  get size(): number {
    return this.rooms.size;
  }

  summaries(): RoomSummary[] {
    return [...this.rooms.values()].filter((room) => room.settings.listed).map(buildSummary);
  }

  // ─── Creating and joining ─────────────────────────────────────────────────────────────

  create(session: Session, patch: RoomSettingsPatch | undefined): { code: string } {
    this.requireFree(session);

    const room: Room = {
      code: this.generateCode(),
      version: 0,
      hostId: session.playerId,
      settings: applyPatch(DEFAULT_ROOM_SETTINGS, patch),
      members: new Map(),
      status: "lobby",
      match: null,
      joinRequests: new Map(),
      chat: new ChatLog(),
      timers: new Set(),
    };
    this.rooms.set(room.code, room);
    this.seat(room, session);
    return { code: room.code };
  }

  requestJoin(session: Session, code: string): JoinRequestOutcome {
    this.requireFree(session);
    const room = this.rooms.get(code);
    if (!room) throw new AppError("NOT_FOUND", "No room with that code.");
    this.requireSeatable(room, session.nickname);

    if (room.settings.autoAcceptJoinRequests) {
      this.seat(room, session);
      return { status: "joined", code: room.code };
    }

    const requestId = randomUUID();
    const expiresAt = this.deps.clock.now() + TIMING.joinRequestTtlMs;
    const request: JoinRequest = {
      requestId,
      playerId: session.playerId,
      nickname: session.nickname,
      expiresAt,
      cancelExpiry: this.schedule(room, TIMING.joinRequestTtlMs, () =>
        this.resolveRequest(room, requestId, "expired"),
      ),
    };
    room.joinRequests.set(requestId, request);
    session.pendingJoin = { code: room.code, requestId };
    this.deps.notifier.toPlayer(room.hostId, "room:joinRequest", buildJoinRequestNotice(request));

    return { status: "pending", requestId, expiresAt: new Date(expiresAt).toISOString() };
  }

  cancelJoin(session: Session, requestId: string): null {
    const pending = session.pendingJoin;
    if (pending?.requestId !== requestId) {
      throw new AppError("NOT_FOUND", "You have no join request with that ID.");
    }
    const room = this.rooms.get(pending.code);
    const request = room?.joinRequests.get(requestId);
    if (room && request) this.dropRequest(room, request);
    session.pendingJoin = null;
    return null;
  }

  respondJoin(session: Session, requestId: string, accept: boolean): null {
    const room = this.requireRoom(session);
    this.requireHost(room, session);
    const request = room.joinRequests.get(requestId);
    if (!request) throw new AppError("NOT_FOUND", "That join request is no longer waiting.");

    if (!accept) {
      this.resolveRequest(room, requestId, "rejected");
      return null;
    }

    const requester = this.deps.sessions.get(request.playerId);
    if (!requester) {
      this.dropRequest(room, request);
      throw new AppError("NOT_FOUND", "That player is no longer online.");
    }
    try {
      this.requireSeatable(room, request.nickname);
    } catch (error) {
      this.resolveRequest(room, requestId, "rejected");
      throw error;
    }

    this.dropRequest(room, request);
    this.deps.notifier.toPlayer(requester.playerId, "room:joinResult", {
      code: room.code,
      status: "accepted",
    });
    this.seat(room, requester);
    return null;
  }

  // ─── Host actions ─────────────────────────────────────────────────────────────────────

  updateSettings(session: Session, patch: RoomSettingsPatch): RoomSettings {
    const room = this.requireRoom(session);
    this.requireHost(room, session);
    this.requireLobby(room);

    room.settings = applyPatch(room.settings, patch);
    this.changed(room);
    return { ...room.settings };
  }

  kick(session: Session, targetId: PlayerId): null {
    const room = this.requireRoom(session);
    this.requireHost(room, session);
    this.requireLobby(room);
    if (targetId === session.playerId)
      throw new AppError("BAD_REQUEST", "You can't kick yourself.");
    if (!room.members.has(targetId)) throw new AppError("NOT_FOUND", "That player is not here.");

    this.removePlayer(room, targetId, "kicked");
    return null;
  }

  startMatch(session: Session): null {
    const room = this.requireRoom(session);
    this.requireHost(room, session);
    this.requireLobby(room);
    const members = membersBySeat(room);
    if (members.length !== MAX_PLAYERS || members.some((m) => !m.connected)) {
      throw new AppError("PLAYERS_NOT_READY");
    }

    this.rejectAllRequests(room);
    room.status = "playing";
    this.notice(room, "info", "The match has started.");
    this.setMatch(
      room,
      createMatch(
        members.map((m) => m.playerId),
        { handsPerMatch: room.settings.handsPerMatch },
        this.deps.rng,
      ),
    );
    return null;
  }

  // ─── Members ──────────────────────────────────────────────────────────────────────────

  leave(session: Session): null {
    const room = this.requireRoom(session);
    this.removePlayer(room, session.playerId, "left");
    return null;
  }

  act(session: Session, action: Action): null {
    const room = this.requireRoom(session);
    if (room.status !== "playing" || room.match === null) throw new AppError("WRONG_PHASE");

    const result = apply(room.match, session.playerId, action);
    if (!result.ok) throw new AppError(result.error);
    this.setMatch(room, result.state);
    return null;
  }

  chat(session: Session, text: string): null {
    const room = this.requireRoom(session);
    const message = createChatMessage(this.deps.clock, "room", session, text);
    room.chat.push(message);
    for (const member of room.members.values()) {
      this.deps.notifier.toPlayer(member.playerId, "chat:message", message);
    }
    return null;
  }

  // ─── Connection lifecycle ─────────────────────────────────────────────────────────────

  /** A session's socket connected (first time or reconnect). */
  onConnect(playerId: PlayerId): void {
    const session = this.deps.sessions.get(playerId);
    if (!session?.roomCode) return;
    const room = this.rooms.get(session.roomCode);
    const member = room?.members.get(playerId);
    if (!room || !member) {
      session.roomCode = null;
      return;
    }

    member.cancelGrace?.();
    member.cancelGrace = null;
    const wasDisconnected = !member.connected;
    member.connected = true;
    if (wasDisconnected) this.notice(room, "success", `${member.nickname} is back.`, playerId);
    this.changed(room);
    this.sendRoomExtras(room, playerId);
  }

  /** A session's live socket disconnected. Members get a grace period to come back. */
  onDisconnect(playerId: PlayerId): void {
    const session = this.deps.sessions.get(playerId);
    if (!session) return;

    if (session.pendingJoin) {
      const room = this.rooms.get(session.pendingJoin.code);
      const request = room?.joinRequests.get(session.pendingJoin.requestId);
      if (room && request) this.dropRequest(room, request);
      session.pendingJoin = null;
    }

    const room = session.roomCode ? this.rooms.get(session.roomCode) : undefined;
    const member = room?.members.get(playerId);
    if (!room || !member) return;

    member.connected = false;
    member.cancelGrace?.();
    member.cancelGrace = this.schedule(room, TIMING.disconnectGraceMs, () => {
      member.cancelGrace = null;
      this.removePlayer(room, playerId, "timeout");
    });
    this.notice(room, "warning", `${member.nickname} lost connection.`, playerId);
    this.changed(room);
  }

  /** Cancels every timer. Used on server shutdown. */
  shutdown(): void {
    for (const room of this.rooms.values()) this.cancelTimers(room);
    this.rooms.clear();
  }

  // ─── The one way a member leaves a room ───────────────────────────────────────────────

  /**
   * Removes a member. Idempotent: removing someone who is not a member does nothing.
   * Handles host migration, match abandonment and deleting the room when it empties.
   */
  removePlayer(room: Room, playerId: PlayerId, reason: RemovalReason): void {
    const member = room.members.get(playerId);
    if (!member) return;

    member.cancelGrace?.();
    room.members.delete(playerId);
    const session = this.deps.sessions.get(playerId);
    if (session?.roomCode === room.code) session.roomCode = null;
    if (reason !== "left") {
      this.deps.notifier.toPlayer(playerId, "room:removed", { code: room.code, reason });
    }

    if (room.members.size === 0) {
      this.deleteRoom(room);
      return;
    }

    const why = {
      left: `${member.nickname} left.`,
      kicked: `${member.nickname} was removed by the host.`,
      timeout: `${member.nickname} did not reconnect in time.`,
    }[reason];
    this.notice(room, "info", why);

    if (room.hostId === playerId) {
      const newHost = nextMemberClockwise(room, member.seat) as Member;
      room.hostId = newHost.playerId;
      this.notice(room, "info", `${newHost.nickname} is now the host.`);
      this.sendPendingRequests(room);
    }

    if (room.status === "playing") {
      room.status = "lobby";
      room.match = null; // pending match timers check for this and do nothing
      this.notice(room, "warning", `The match was abandoned because ${member.nickname} left.`);
    }

    this.changed(room);
  }

  // ─── Internals ────────────────────────────────────────────────────────────────────────

  private seat(room: Room, session: Session): void {
    const seat = lowestFreeSeat(room);
    if (seat === null) throw new AppError("ROOM_FULL");

    // A finished match only matters to the players who were in it.
    if (room.match?.phase === "matchComplete") room.match = null;

    room.members.set(session.playerId, {
      playerId: session.playerId,
      nickname: session.nickname,
      seat,
      connected: session.socketId !== null,
      cancelGrace: null,
    });
    session.roomCode = room.code;
    session.pendingJoin = null;

    if (room.members.size > 1) {
      this.notice(room, "success", `${session.nickname} joined.`, session.playerId);
    }
    if (room.members.size === MAX_PLAYERS) this.rejectAllRequests(room);
    this.changed(room);
    this.sendRoomExtras(room, session.playerId);
  }

  private setMatch(room: Room, state: MatchState): void {
    room.match = state;

    const pause =
      state.phase === "trickComplete"
        ? room.settings.revealDelayMs
        : state.phase === "handComplete"
          ? TIMING.handSummaryMs
          : null;
    if (pause !== null) {
      this.schedule(room, pause, () => {
        // Only advance the exact state this timer was set for; anything else means the
        // match moved on or was abandoned in the meantime.
        if (room.match === state) this.setMatch(room, advance(state, this.deps.rng));
      });
    }

    if (state.phase === "matchComplete") {
      room.status = "lobby";
      const names = standings(state)
        .filter((s) => s.rank === 1)
        .map((s) => room.members.get(s.playerId)?.nickname ?? "?")
        .join(" and ");
      this.notice(room, "success", `Match over: ${names} won!`);
    }

    this.changed(room);
  }

  private resolveRequest(room: Room, requestId: string, status: "rejected" | "expired"): void {
    const request = room.joinRequests.get(requestId);
    if (!request) return;
    this.dropRequest(room, request);
    this.deps.notifier.toPlayer(request.playerId, "room:joinResult", { code: room.code, status });
  }

  /** Removes a request without telling the requester anything. */
  private dropRequest(room: Room, request: JoinRequest): void {
    request.cancelExpiry();
    room.joinRequests.delete(request.requestId);
    const session = this.deps.sessions.get(request.playerId);
    if (session?.pendingJoin?.requestId === request.requestId) session.pendingJoin = null;
    this.deps.notifier.toPlayer(room.hostId, "room:joinRequestResolved", {
      requestId: request.requestId,
    });
  }

  private rejectAllRequests(room: Room): void {
    for (const requestId of [...room.joinRequests.keys()]) {
      this.resolveRequest(room, requestId, "rejected");
    }
  }

  private deleteRoom(room: Room): void {
    this.rejectAllRequests(room);
    this.cancelTimers(room);
    this.rooms.delete(room.code);
    this.deps.onListChanged();
  }

  /** Sends the room view to every member, each built for that member. */
  private changed(room: Room): void {
    room.version += 1;
    for (const member of room.members.values()) {
      this.deps.notifier.toPlayer(
        member.playerId,
        "room:state",
        buildRoomView(room, member.playerId),
      );
    }
    this.deps.onListChanged();
  }

  /** Chat history, and pending join requests for the host, after entering or reconnecting. */
  private sendRoomExtras(room: Room, playerId: PlayerId): void {
    this.deps.notifier.toPlayer(playerId, "chat:history", {
      scope: "room",
      messages: room.chat.list(),
    });
    if (room.hostId === playerId) this.sendPendingRequests(room);
  }

  private sendPendingRequests(room: Room): void {
    for (const request of room.joinRequests.values()) {
      this.deps.notifier.toPlayer(room.hostId, "room:joinRequest", buildJoinRequestNotice(request));
    }
  }

  private notice(room: Room, kind: NoticeKind, text: string, except?: PlayerId): void {
    for (const member of room.members.values()) {
      if (member.playerId !== except) {
        this.deps.notifier.toPlayer(member.playerId, "room:notice", { kind, text });
      }
    }
  }

  /**
   * Schedules a room timer. It is tracked so it can be cancelled with the room, does nothing
   * if the room has since been deleted, and logs instead of crashing if the callback throws.
   */
  private schedule(room: Room, delayMs: number, callback: () => void): Cancel {
    const cancelTimer = this.deps.clock.schedule(() => {
      room.timers.delete(cancel);
      if (this.rooms.get(room.code) !== room) return;
      try {
        callback();
      } catch (error) {
        this.deps.log.error({ err: error, roomCode: room.code }, "room timer failed");
      }
    }, delayMs);
    const cancel: Cancel = () => {
      cancelTimer();
      room.timers.delete(cancel);
    };
    room.timers.add(cancel);
    return cancel;
  }

  private cancelTimers(room: Room): void {
    for (const cancel of [...room.timers]) cancel();
  }

  private generateCode(): string {
    const { alphabet, length } = ROOM_CODE;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = Array.from({ length }, () => alphabet[this.deps.rng(alphabet.length)]).join("");
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Could not generate a unique room code");
  }

  // ─── Guards ───────────────────────────────────────────────────────────────────────────

  /** Not in a room and not waiting on a join request. */
  private requireFree(session: Session): void {
    if (session.roomCode !== null) throw new AppError("ALREADY_IN_ROOM");
    if (session.pendingJoin !== null) throw new AppError("REQUEST_PENDING");
  }

  private requireRoom(session: Session): Room {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : undefined;
    if (!room?.members.has(session.playerId)) throw new AppError("NOT_IN_ROOM");
    return room;
  }

  private requireHost(room: Room, session: Session): void {
    if (room.hostId !== session.playerId) throw new AppError("NOT_HOST");
  }

  private requireLobby(room: Room): void {
    if (room.status !== "lobby") throw new AppError("ROOM_IN_MATCH");
  }

  private requireSeatable(room: Room, nickname: string): void {
    this.requireLobby(room);
    if (room.members.size >= MAX_PLAYERS) throw new AppError("ROOM_FULL");
    if ([...room.members.values()].some((m) => sameName(m.nickname, nickname))) {
      throw new AppError("NAME_TAKEN");
    }
  }
}
