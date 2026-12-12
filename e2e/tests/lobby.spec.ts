// Lobby and room membership flows across several browsers.
import { expect, test } from "@playwright/test";
import { askToJoin, createRoom, joinRequest, letIn, newPlayer } from "./players";

test("a declined request, global chat, and the host handing over when leaving", async ({
  browser,
}) => {
  const host = await newPlayer(browser, "hana");
  const guest = await newPlayer(browser, "gus");
  const stranger = await newPlayer(browser, "sam");

  // Global chat reaches everyone in the lobby, attributed by the server.
  await stranger.page.getByLabel("Message", { exact: true }).fill("anyone playing?");
  await stranger.page.getByRole("button", { name: "Send message" }).click();
  await expect(guest.page.getByRole("region", { name: "Everyone" })).toContainText(
    "sam anyone playing?",
  );

  // A new room appears in the open rooms list for others.
  const code = await createRoom(host);
  const listing = stranger.page.getByRole("listitem").filter({ hasText: code });
  await expect(listing).toContainText("Hosted by hana");
  await expect(listing).toContainText("1 of 4 seated");

  // The host declines one request and accepts another.
  await askToJoin(stranger, code);
  await joinRequest(host, "sam").getByRole("button", { name: "Decline" }).click();
  await expect(stranger.page.getByText("The host declined your request.")).toBeVisible();
  await expect(stranger.page.getByRole("status")).toHaveCount(0);

  // The guest uses the invite link instead of typing the code.
  const link = await host.page.getByLabel("Invite link").inputValue();
  expect(link).toMatch(new RegExp(`/join/${code}$`));
  await guest.page.goto(link);
  await expect(guest.page.getByRole("status")).toContainText(`Waiting for the host of ${code}`);
  await letIn(host, guest, code);
  await expect(listing).toContainText("2 of 4 seated");

  // The host leaves; the guest becomes host and the room stays open.
  await host.page.getByRole("button", { name: "Leave room" }).click();
  await host.page
    .getByRole("dialog", { name: "Leave this room?" })
    .getByRole("button", { name: "Leave room" })
    .click();
  await host.page.waitForURL("**/play");
  await expect(guest.page.getByText("gus is now the host.")).toBeVisible();
  await expect(guest.page.getByRole("button", { name: "Start match" })).toBeVisible();
  await expect(listing).toContainText("Hosted by gus");
  await expect(listing).toContainText("1 of 4 seated");

  // In the lobby, a player can change their nickname, then sign out for good.
  const menu = (name: string) =>
    stranger.page.getByRole("button", { name: new RegExp(`Playing as ${name}$`) });
  await menu("sam").click();
  await stranger.page.getByRole("button", { name: "Change nickname" }).click();
  const rename = stranger.page.getByRole("dialog", { name: "Change nickname" });
  await rename.getByLabel("Nickname").fill("sammy");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(menu("sammy")).toBeVisible();

  await menu("sammy").click();
  await stranger.page.getByRole("button", { name: "Sign out" }).click();
  await expect(stranger.page.getByLabel("Nickname")).toBeVisible();
  await stranger.page.reload();
  await expect(stranger.page.getByLabel("Nickname")).toBeVisible();

  for (const player of [host, guest, stranger]) await player.close();
});
