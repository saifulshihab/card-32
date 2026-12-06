import type { PlayerId } from "@card-32/engine";
import { z } from "zod";
import type { AckError } from "./errors";
import { NicknameSchema } from "./schemas";

export { HTTP_ROUTES } from "./routes";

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
