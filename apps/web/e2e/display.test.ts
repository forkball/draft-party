import { expect, test } from "@playwright/test";
import { browserFor, guest, joinReady, lobby, nameFestivals, playDraft } from "./helpers.ts";

test("a shared display shows the lobby and the draft, and the phones play nothing", async ({
  browser,
  request,
}) => {
  const players = [await guest(request, "Ana"), await guest(request, "Ben")];
  const code = await lobby(request, players, { display: true });
  const ana = await browserFor(browser, players[0]);
  await ana.goto(`/r/${code}`);
  await expect(ana.getByRole("link", { name: /\/display$/ })).toBeVisible();

  // Anyone with the code opens the display, without joining.
  const display = await browserFor(browser);
  await display.goto(`/r/${code}/display`);
  await expect(display.getByText(code, { exact: true })).toBeVisible();
  for (const name of ["Ana", "Ben"]) {
    await expect(display.getByRole("listitem").filter({ hasText: name })).toBeVisible();
  }
  await display.getByRole("button", { name: "Turn on the sound" }).click();
  await expect(display.getByRole("button", { name: "Sound on" })).toBeVisible();

  await ana.getByRole("button", { name: "Start the draft" }).click();
  const lot = (page: typeof ana) => page.getByRole("region", { name: "Up for auction" });
  await expect(lot(ana)).toBeVisible();
  await expect(lot(display)).toBeVisible();
  await expect(lot(display).getByRole("heading")).toHaveText(
    (await lot(ana).getByRole("heading").textContent())!,
  );
  await expect(display.getByRole("timer")).toBeVisible();

  // The display plays the artists, so the phones offer no sample, and the display has only its sound toggle.
  await expect(lot(ana).getByRole("button", { name: /sample of/ })).toHaveCount(0);
  await expect(ana.getByText("The room's shared display plays each artist.")).toBeVisible();
  await expect(lot(display).getByRole("button", { name: /sample of/ })).toHaveCount(0);
  await expect(display.getByRole("button", { name: "Sound on" })).toBeVisible();
});

test("once the draft ends, the display shows the vote without a ballot", async ({
  browser,
  request,
}) => {
  const players = [await guest(request, "Ana"), await guest(request, "Ben")];
  const code = await lobby(request, players, { display: true });
  const display = await browserFor(browser);
  await display.goto(`/r/${code}/display`);
  await expect(display.getByRole("listitem").filter({ hasText: "Ben" })).toBeVisible();

  await playDraft(code, players);

  // The players name their festivals first.
  await expect(display.getByRole("heading", { name: "Name your festivals" })).toBeVisible();
  await expect(display.getByText("Voting opens in")).toBeVisible();
  await nameFestivals(request, code, players);

  await expect(display.getByRole("heading", { name: "Vote on your phones" })).toBeVisible();
  await expect(display.getByText(`/vote/${code}`)).toBeVisible();
  await expect(display.getByText(/Voting closes in/)).toBeVisible();
  await expect(display.getByText("0 votes", { exact: true })).toBeVisible();
  await expect(display.getByRole("button", { name: /Vote|Abstain/ })).toHaveCount(0);
});

test("the shared screen creates the room, hosts it without a seat, and starts the draft", async ({
  browser,
  request,
}) => {
  const display = await browserFor(browser);
  await display.goto("/");
  await display.getByRole("button", { name: "Create a room" }).click();
  await display.getByLabel(/TV or laptop everyone watches/).click();
  await display.getByRole("button", { name: "Create room" }).click();
  await expect(display).toHaveURL(/\/r\/\w{6}\/display$/);
  const code = new URL(display.url()).pathname.split("/")[2]!;

  const players = [await guest(request, "Ana"), await guest(request, "Ben")];
  await joinReady(request, code, players);
  const seats = display.getByRole("region", { name: "Players" });
  await expect(seats.getByRole("heading")).toHaveText("Players (2/4)");
  await expect(seats.getByText("Owner")).toHaveCount(0);

  const ana = await browserFor(browser, players[0]);
  await ana.goto(`/r/${code}`);
  await expect(ana.getByRole("button", { name: "Start the draft" })).toHaveCount(0);

  await display.getByRole("button", { name: "Start the draft" }).click();
  const lot = (page: typeof ana) => page.getByRole("region", { name: "Up for auction" });
  await expect(lot(display)).toBeVisible();
  await expect(lot(ana)).toBeVisible();
  await expect(display.getByRole("button", { name: "Cancel draft" })).toBeVisible();
});
