import { randomUUID } from "node:crypto";
import { CHAT, type ChatMessage, type ChatScope } from "@card-32/protocol";
import type { Clock } from "./clock";
import type { Session } from "./sessions";

/** The most recent messages, oldest first, capped at `capacity`. */
export class ChatLog {
  private readonly messages: ChatMessage[] = [];

  constructor(private readonly capacity: number = CHAT.historySize) {}

  push(message: ChatMessage): void {
    this.messages.push(message);
    if (this.messages.length > this.capacity) this.messages.shift();
  }

  list(): readonly ChatMessage[] {
    return [...this.messages];
  }
}

/** The sender comes from the session, never from the client's payload. */
export const createChatMessage = (
  clock: Clock,
  scope: ChatScope,
  sender: Session,
  text: string,
): ChatMessage => ({
  id: randomUUID(),
  scope,
  from: { playerId: sender.playerId, nickname: sender.nickname },
  text,
  sentAt: new Date(clock.now()).toISOString(),
});
