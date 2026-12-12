// Four real browsers play a full hand against the real server.
// One player is on a phone-sized screen; one reloads mid-hand and carries on.
import { devices, expect, type Locator, type Page, test } from "@playwright/test";
import {
  actIfMyTurn,
  askToJoin,
  createRoom,
  dragLowestCardToTable,
  hand,
  handValues,
  letIn,
  newPlayer,
  type Player,
  pickOption,
  standings,
  table,
} from "./players";

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Every element matched by `locator` lies horizontally within the viewport. */
async function expectInsideViewport(page: Page, locator: Locator): Promise<void> {
  const width = page.viewportSize()?.width ?? 0;
  const boxes = await locator.evaluateAll((els) =>
    els.map((el) => ({
      left: el.getBoundingClientRect().left,
      right: el.getBoundingClientRect().right,
    })),
  );
  expect(boxes.length).toBeGreaterThan(0);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(width);
  }
}

async function expectFitsPhone(page: Page): Promise<void> {
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  await expectInsideViewport(page, hand(page).getByRole("button"));
  // Every seat plate shows a Score: four of them, all on screen.
  const plates = page.getByRole("main").locator("dl");
  await expect(plates).toHaveCount(4);
  await expectInsideViewport(page, plates);
}

test("four players join, play a full hand, and see the same final standings", async ({
  browser,
}, testInfo) => {
  const host = await newPlayer(browser, "alice");
  const bob = await newPlayer(browser, "bob");
  const carol = await newPlayer(browser, "carol");
  const { defaultBrowserType: _, ...phone } = devices["Pixel 7"] ?? {};
  const dave = await newPlayer(browser, "dave", phone);
  const everyone: Player[] = [host, bob, carol, dave];

  // ── Room and join requests ──────────────────────────────────────────────────────────
  const code = await createRoom(host);
  for (const player of [bob, carol, dave]) {
    await askToJoin(player, code);
    await letIn(host, player, code);
  }
  for (const player of everyone) {
    await expect(
      player.page.getByRole("list", { name: "Seats" }).getByRole("listitem"),
    ).toHaveCount(4);
  }

  // ── Short match: 1 hand, 1 s trick reveal ───────────────────────────────────────────
  // Settings are saved as they change; wait for each change to come back from the server.
  for (let hands = 4; hands >= 1; hands -= 1) {
    await host.page.getByRole("button", { name: "Fewer hands" }).click();
    await expect(
      host.page.getByRole("status", {
        name: `${hands} ${hands === 1 ? "hand" : "hands"} per match`,
      }),
    ).toBeVisible();
  }
  await pickOption(host.page, "1s");
  await host.page.getByRole("button", { name: "Start match" }).click();

  // ── Each player sees only their own 8 cards, and together they are the whole deck ──
  const dealt: number[][] = [];
  for (const player of everyone) {
    await expect(hand(player.page).getByRole("button")).toHaveCount(8);
    dealt.push(await handValues(player.page));
  }
  expect(new Set(dealt.flat()).size).toBe(32);

  // ── The phone layout fits: whole hand and every seat on screen, no sideways scroll ──
  await expectFitsPhone(dave.page);
  await dave.page.screenshot({ path: testInfo.outputPath("phone-table.png"), fullPage: true });
  await host.page.screenshot({ path: testInfo.outputPath("desktop-table.png") });

  // ── Play the hand out, reloading one player's page after the second trick ───────────
  let reloaded = false;
  let dragged = false;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if ((await standings(host.page).count()) > 0) break;

    if (!reloaded && (await host.page.getByText("Trick 3 of 8").isVisible())) {
      const before = await handValues(carol.page);
      await carol.page.reload();
      await expect(hand(carol.page).getByRole("button")).toHaveCount(before.length);
      expect(await handValues(carol.page)).toEqual(before);
      reloaded = true;
    }

    // Once, a player leading a trick drags their card instead of tapping it. It must land
    // face down for everyone: nobody's table shows its number until the trick is complete.
    if (!dragged) {
      for (const player of [host, bob, carol]) {
        const leading =
          (await player.page.getByText("Your turn.").isVisible()) &&
          (await table(player.page).getByText("Face-down card").count()) === 0 &&
          (await table(player.page)
            .getByText(/^Card \d+$/)
            .count()) === 0;
        if (!leading) continue;
        const card = await dragLowestCardToTable(player.page);
        for (const viewer of everyone) {
          await expect(table(viewer.page).getByText("Face-down card")).toHaveCount(1);
          await expect(table(viewer.page).getByText(`Card ${card}`, { exact: true })).toHaveCount(
            0,
          );
        }
        dragged = true;
        break;
      }
    }

    let acted = false;
    for (const player of everyone) acted = (await actIfMyTurn(player.page)) || acted;
    expect(await sidewaysOverflow(dave.page)).toBeLessThanOrEqual(0);
    if (!acted) await host.page.waitForTimeout(150);
  }
  expect(reloaded).toBe(true);
  expect(dragged).toBe(true);

  // ── Everyone sees the same final standings ───────────────────────────────────────────
  const tables: string[][] = [];
  for (const player of everyone) {
    const final = standings(player.page);
    await expect(final).toBeVisible();
    const rows = await final.locator("tbody tr").allInnerTexts();
    expect(rows).toHaveLength(4);
    // Each player sees themselves as "You"; normalise so the tables can be compared.
    tables.push(rows.map((row) => row.replace("You", player.nickname).replace(/\s+/g, " ")));
  }
  for (const table of tables) expect(table).toEqual(tables[0]);
  await expect(standings(host.page).getByRole("button", { name: "Play again" })).toBeEnabled();
  await expect(standings(bob.page).getByRole("button", { name: "Play again" })).toHaveCount(0);

  expect(await sidewaysOverflow(dave.page)).toBeLessThanOrEqual(0);
  await expectInsideViewport(dave.page, standings(dave.page));
  await dave.page.screenshot({ path: testInfo.outputPath("phone-standings.png"), fullPage: true });
  for (const player of everyone) await player.close();
});
