// Helpers that act the way a person would: through labels, roles and visible text.
import { type Browser, type BrowserContextOptions, expect, type Page } from "@playwright/test";

export interface Player {
  readonly nickname: string;
  readonly page: Page;
  close(): Promise<void>;
}

/** Opens a fresh browser context (its own session) and picks a nickname. */
export async function newPlayer(
  browser: Browser,
  nickname: string,
  options: BrowserContextOptions = {},
): Promise<Player> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto("/play");
  await page.getByLabel("Nickname").fill(nickname);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Playing as")).toContainText(nickname);
  return { nickname, page, close: () => context.close() };
}

export async function createRoom(host: Player): Promise<string> {
  await host.page.getByRole("button", { name: "Create a room" }).click();
  await host.page.waitForURL(/\/room\/[A-Z0-9]{6}$/);
  return host.page.url().slice(-6);
}

export async function askToJoin(player: Player, code: string): Promise<void> {
  await player.page.getByLabel("Join with a code").fill(code.toLowerCase());
  await player.page.getByRole("button", { name: "Ask to join" }).first().click();
  await expect(player.page.getByRole("status")).toContainText(`Waiting for the host of ${code}`);
}

/** The host's card for one join request. */
export const joinRequest = (host: Player, nickname: string) =>
  host.page
    .getByRole("region", { name: "Join requests" })
    .locator("> div")
    .filter({ hasText: `${nickname} wants to join` });

export async function letIn(host: Player, player: Player, code: string): Promise<void> {
  await joinRequest(host, player.nickname).getByRole("button", { name: "Let in" }).click();
  await player.page.waitForURL(`**/room/${code}`);
}

/** The player's own hand on the table (not the copy shown in the bid dialog). */
export const hand = (page: Page) =>
  page.getByRole("main").getByRole("list", { name: "Your cards" });

export async function handValues(page: Page): Promise<number[]> {
  const labels = await hand(page)
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label") ?? ""));
  return labels.map((label) => Number(label.replace(/\D/g, "")));
}

/**
 * Takes whatever action the game is waiting for on this page, if any:
 * a bid of 1 in the bid dialog, or playing the lowest card by tapping it twice.
 * Returns true if it acted.
 */
export async function actIfMyTurn(page: Page): Promise<boolean> {
  const bidDialog = page.getByRole("dialog", { name: "How many tricks will you win?" });
  if (await bidDialog.isVisible()) {
    // The radio itself is visually hidden behind its label; `force` clicks it directly.
    await bidDialog.getByRole("radio", { name: "1", exact: true }).check({ force: true });
    await bidDialog.getByRole("button", { name: "Bid 1" }).click();
    await expect(bidDialog).toBeHidden();
    return true;
  }
  if (await page.getByText("Your turn.").isVisible()) {
    const card = hand(page).locator("button:not([disabled])").first();
    if ((await card.count()) === 0) return false;
    const label = await card.getAttribute("aria-label");
    const value = label?.replace(/\D/g, "");
    await card.click();
    await page.getByRole("button", { name: `Play ${value}`, pressed: true }).click();
    return true;
  }
  return false;
}

export const standings = (page: Page) => page.getByRole("region", { name: "Final standings" });
