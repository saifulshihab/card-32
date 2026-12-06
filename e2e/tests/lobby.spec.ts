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
  await expect(listing).toContainText("Hosted by hana. 1 of 4 seats taken.");

  // The host declines one request and accepts another.
  await askToJoin(stranger, code);
  await joinRequest(host, "sam").getByRole("button", { name: "Decline" }).click();
  await expect(stranger.page.getByText("The host declined your request.")).toBeVisible();
  await expect(stranger.page.getByRole("status")).toHaveCount(0);

  await askToJoin(guest, code);
  await letIn(host, guest, code);
  await expect(listing).toContainText("2 of 4 seats taken.");

  // The host leaves; the guest becomes host and the room stays open.
  await host.page.getByRole("button", { name: "Leave room" }).click();
  await host.page
    .getByRole("dialog", { name: "Leave this room?" })
    .getByRole("button", { name: "Leave room" })
    .click();
  await host.page.waitForURL("**/play");
  await expect(guest.page.getByText("gus is now the host.")).toBeVisible();
  await expect(guest.page.getByRole("button", { name: "Start match" })).toBeVisible();
  await expect(listing).toContainText("Hosted by gus. 1 of 4 seats taken.");

  for (const player of [host, guest, stranger]) await player.close();
});
