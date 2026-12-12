import { ERROR_MESSAGES, type ErrorCode } from "@card-32/protocol";

/** An expected failure that is reported to the client as `{ ok: false, error }`. */
export class AppError extends Error {
  override name = "AppError";

  constructor(
    readonly code: ErrorCode,
    message: string = ERROR_MESSAGES[code],
  ) {
    super(message);
  }
}
