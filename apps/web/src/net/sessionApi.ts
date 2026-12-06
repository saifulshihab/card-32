import type { CreateSessionResponse, HttpErrorBody } from "@card-32/protocol";
import { ERROR_MESSAGES } from "@card-32/protocol/errors";
import { HTTP_ROUTES } from "@card-32/protocol/routes";
import { SERVER_URL } from "../config";

// sessionStorage is per tab and survives a refresh: two tabs are two players,
// and reloading the page keeps your seat.
const TOKEN_KEY = "card-32.token";

export const loadToken = (): string | null => sessionStorage.getItem(TOKEN_KEY);
export const saveToken = (token: string): void => sessionStorage.setItem(TOKEN_KEY, token);
export const clearToken = (): void => sessionStorage.removeItem(TOKEN_KEY);

export async function createSession(nickname: string): Promise<CreateSessionResponse> {
  let response: Response;
  try {
    response = await fetch(`${SERVER_URL}${HTTP_ROUTES.createSession}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname }),
    });
  } catch {
    throw new Error("Can't reach the game server. Check your connection and try again.");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as HttpErrorBody | null;
    throw new Error(body?.error.message ?? ERROR_MESSAGES.INTERNAL);
  }
  return (await response.json()) as CreateSessionResponse;
}
