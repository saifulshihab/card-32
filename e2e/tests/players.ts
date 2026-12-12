// Helpers that act the way a person would: through labels, roles and visible text.
import {
  type Browser,
  type BrowserContextOptions,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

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

/** The host's card for one join request (in an open seat, or floating during a match). */
export const joinRequest = (host: Player, nickname: string) =>
  host.page.getByRole("group", { name: `${nickname} wants to join` });

export async function letIn(host: Player, player: Player, code: string): Promise<void> {
  await joinRequest(host, player.nickname).getByRole("button", { name: "Let in" }).click();
  await player.page.waitForURL(`**/room/${code}`);
}

/** The player's own cards: under the table, or in the bid panel while they bid. */
export const hand = (page: Page) =>
  page.getByRole("main").getByRole("list", { name: "Your cards" });

export async function handValues(page: Page): Promise<number[]> {
  const labels = await hand(page)
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label") ?? ""));
  return labels.map((label) => Number(label.replace(/\D/g, "")));
}

/** Picks a visually hidden radio by clicking its label, and checks that it took. */
export async function pickOption(scope: Locator | Page, name: string): Promise<void> {
  const page = "page" in scope ? scope.page() : scope;
  // `has` is matched inside each label, so it is built from the page, not from `scope`.
  const radio = page.getByRole("radio", { name, exact: true });
  await scope.locator("label").filter({ has: radio }).click();
  await expect(scope.getByRole("radio", { name, exact: true })).toBeChecked();
}

/**
 * Takes whatever action the game is waiting for on this page, if any:
 * a bid of 1 in the bid panel, or playing the lowest card by tapping it twice.
 * Returns true if it acted.
 */
export async function actIfMyTurn(page: Page): Promise<boolean> {
  const bidPanel = page.getByRole("region", { name: "How many tricks will you win?" });
  if (await bidPanel.isVisible()) {
    // The radio itself is visually hidden; a person clicks its label.
    await pickOption(bidPanel, "1");
    await bidPanel.getByRole("button", { name: "Bid 1" }).click();
    await expect(bidPanel).toBeHidden();
    return true;
  }
  if (await page.getByText("Your turn.").isVisible()) {
    const card = hand(page).locator("button:not([disabled])").first();
    if ((await card.count()) === 0) return false;
    const label = await card.getAttribute("aria-label");
    const value = label?.replace(/\D/g, "");
    await card.click();
    await page.getByRole("button", { name: `Play ${value}`, exact: true, pressed: true }).click();
    return true;
  }
  return false;
}

export const standings = (page: Page) => page.getByRole("region", { name: "Final standings" });

export const table = (page: Page) => page.getByRole("region", { name: "Cards on the table" });

/**
 * Plays the lowest card by dragging it onto the table, moving the mouse in small steps the
 * way a person does. Returns the card played.
 */
export async function dragLowestCardToTable(page: Page): Promise<number> {
  const card = hand(page).locator("button:not([disabled])").first();
  const value = Number((await card.getAttribute("aria-label"))?.replace(/\D/g, ""));
  const from = await card.boundingBox();
  const to = await table(page).boundingBox();
  if (!from || !to) throw new Error("card or table not visible");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.mouse.up();
  // exact: "Card 2" must not also match cards 20–29 still in the hand.
  await expect(hand(page).getByRole("button", { name: `Card ${value}`, exact: true })).toHaveCount(
    0,
  );
  return value;
}
