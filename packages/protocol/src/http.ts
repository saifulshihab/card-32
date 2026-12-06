import type { PlayerId } from "@card-32/engine";
import { z } from "zod";
import type { AckError } from "./errors";
import { NicknameSchema } from "./schemas";

export const HTTP_ROUTES = {
  health: "/healthz",
  createSession: "/sessions",
} as const;

export const CreateSessionRequestSchema = z.object({ nickname: NicknameSchema });
export type CreateSessionRequest = z.input<typeof CreateSessionRequestSchema>;

export interface CreateSessionResponse {
  /** Secret. Sent as `auth.token` when connecting the socket; never logged. */
  readonly token: string;
  readonly playerId: PlayerId;
  readonly nickname: string;
}

export interface HttpErrorBody {
  readonly error: AckError;
}
