// In-process server and socket clients for integration tests.
import { seededRng } from "@card-32/engine";
import type {
  Ack,
  ClientEventName,
  ClientEventPayload,
  ClientEventResults,
  ClientToServerEvents,
  CreateSessionResponse,
  RoomView,
  ServerToClientEvents,
} from "@card-32/protocol";
import { SESSION_CREATE_PER_MINUTE } from "@card-32/protocol";
import { io, type Socket } from "socket.io-client";
import { type App, createApp } from "../src/app";
import type { Config } from "../src/config";
import { ManualClock } from "./manualClock";

export const TEST_ORIGIN = "http://localhost:5173";

const testConfig: Config = {
  port: 0,
  host: "127.0.0.1",
  nodeEnv: "test",
  allowedOrigins: [TEST_ORIGIN],
  logLevel: "silent",
  trustProxy: false,
  sessionsPerMinute: SESSION_CREATE_PER_MINUTE,
};

type ServerEvent = keyof ServerToClientEvents;
type ServerEventArg<E extends ServerEvent> = Parameters<ServerToClientEvents[E]>[0];
type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const WAIT_MS = 2_000;

export class TestServer {
  private readonly clients: TestClient[] = [];

  private constructor(
    readonly app: App,
    readonly url: string,
    readonly clock: ManualClock,
  ) {}

  static async start(seed = 1): Promise<TestServer> {
    const clock = new ManualClock();
    const app = await createApp({ config: testConfig, rng: seededRng(seed), clock });
    const url = await app.listen();
    return new TestServer(app, url, clock);
  }

  async createSession(nickname: string): Promise<CreateSessionResponse> {
    const response = await fetch(`${this.url}/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname }),
    });
    if (response.status !== 201) throw new Error(`createSession failed: ${response.status}`);
    return (await response.json()) as CreateSessionResponse;
  }

  /** Creates a session and connects a socket with its token. */
  async connect(nickname: string): Promise<TestClient> {
    const session = await this.createSession(nickname);
    return this.connectWith(session);
  }

  async connectWith(session: CreateSessionResponse): Promise<TestClient> {
    const client = new TestClient(this.url, session);
    this.clients.push(client);
    await client.waitFor("session:ready");
    return client;
  }

  /** Lets queued socket traffic arrive (for asserting that something did NOT happen). */
  settle(ms = 50): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async close(): Promise<void> {
    for (const client of this.clients) client.close();
    await this.app.close();
  }
}

export class TestClient {
  readonly socket: ClientSocket;
  /** Every server event received, in order. */
  readonly received: { event: ServerEvent; arg: unknown }[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(
    url: string,
    readonly session: CreateSessionResponse,
  ) {
    this.socket = io(url, {
      auth: { token: session.token },
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
    });
    this.socket.onAny((event: ServerEvent, arg: unknown) => {
      this.received.push({ event, arg });
      for (const listener of this.listeners) listener();
    });
  }

  get playerId(): string {
    return this.session.playerId;
  }

  /** The latest room view received, if any. */
  get room(): RoomView | undefined {
    return this.all("room:state").at(-1);
  }

  all<E extends ServerEvent>(event: E): ServerEventArg<E>[] {
    return this.received.filter((r) => r.event === event).map((r) => r.arg as ServerEventArg<E>);
  }

  /** Sends an event and returns the acknowledgement. */
  request<E extends ClientEventName>(
    event: E,
    payload: ClientEventPayload<E>,
  ): Promise<Ack<ClientEventResults[E]>> {
    const emit = this.socket.timeout(WAIT_MS).emitWithAck as unknown as (
      e: string,
      p: unknown,
    ) => Promise<Ack<ClientEventResults[E]>>;
    return emit.call(this.socket.timeout(WAIT_MS), event, payload);
  }

  /** Sends an event and returns its data, failing the test if it was rejected. */
  async ok<E extends ClientEventName>(
    event: E,
    payload: ClientEventPayload<E>,
  ): Promise<ClientEventResults[E]> {
    const ack = await this.request(event, payload);
    if (!ack.ok) throw new Error(`${event} failed: ${ack.error.code} ${ack.error.message}`);
    return ack.data;
  }

  /** Sends an event and returns the error code it was rejected with. */
  async error<E extends ClientEventName>(
    event: E,
    payload: ClientEventPayload<E>,
  ): Promise<string> {
    const ack = await this.request(event, payload);
    if (ack.ok) throw new Error(`${event} unexpectedly succeeded`);
    return ack.error.code;
  }

  /**
   * Resolves with the first received `event` (past or future) matching `predicate`
   * that is at or after index `from` in `received`.
   */
  waitFor<E extends ServerEvent>(
    event: E,
    predicate: (arg: ServerEventArg<E>) => boolean = () => true,
    from = 0,
  ): Promise<ServerEventArg<E>> {
    const find = () =>
      this.received
        .slice(from)
        .find((r) => r.event === event && predicate(r.arg as ServerEventArg<E>));
    return new Promise((resolve, reject) => {
      const done = () => {
        const match = find();
        if (!match) return false;
        this.listeners.delete(check);
        clearTimeout(timer);
        resolve(match.arg as ServerEventArg<E>);
        return true;
      };
      const check = () => {
        done();
      };
      const timer = setTimeout(() => {
        this.listeners.delete(check);
        reject(new Error(`Timed out waiting for ${event} (${this.session.nickname})`));
      }, WAIT_MS);
      if (!done()) this.listeners.add(check);
    });
  }

  /** Waits until the latest room view satisfies `predicate`. */
  waitForRoom(predicate: (room: RoomView) => boolean): Promise<RoomView> {
    return this.waitFor("room:state", (room) => predicate(room) && room === this.room);
  }

  /** Index to pass as `from` to only match events received after this point. */
  mark(): number {
    return this.received.length;
  }

  close(): void {
    this.socket.disconnect();
  }
}

/** Creates a room with `host` and seats the others by request + approval. */
export async function fillRoom(host: TestClient, others: TestClient[]): Promise<string> {
  const { code } = await host.ok("room:create", {});
  for (const player of others) {
    const outcome = await player.ok("room:requestJoin", { code });
    if (outcome.status !== "pending") throw new Error("expected a pending request");
    await host.waitFor("room:joinRequest", (r) => r.requestId === outcome.requestId);
    await host.ok("room:respondJoin", { requestId: outcome.requestId, accept: true });
    await player.waitForRoom((room) => room.code === code);
  }
  return code;
}
