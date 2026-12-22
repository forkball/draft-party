import { expect, test } from "@playwright/test";
import { browserFor, guest, joinReady, lobby, nameFestivals, playDraft } from "./helpers.ts";

test("a shared display shows the lobby and the draft, and the phones play nothing", async ({
  browser,
  request,
}) => {
  const players = [await guest(request, "Ana"), await guest(request, "Ben")];
  const code = await lobby(request, players, {
    display: true,
    genres: ["rock"],
    decades: [1980, 1990],
  });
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
  const filters = display.getByTestId("room-filters");
  await expect(filters).toContainText("Rock · 1980s, 1990s");
  // On from the start, for the host who starts the draft from here.
  await expect(display.getByRole("button", { name: "Sound on" })).toBeVisible();

  await ana.getByRole("button", { name: "Start the draft" }).click();
  const lot = (page: typeof ana) => page.getByRole("region", { name: "Up for auction" });
  await expect(lot(ana)).toBeVisible();
  await expect(lot(display)).toBeVisible();
  await expect(lot(display).getByRole("heading")).toHaveText(
    (await lot(ana).getByRole("heading").textContent())!,
  );
  await expect(display.getByRole("timer")).toBeVisible();
  await expect(filters).toBeVisible();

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
  await display.getByLabel("Here", { exact: true }).click();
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

  // The genres and decades lead the settings.
  await display.getByRole("button", { name: "Settings" }).click();
  const titles = display.getByRole("dialog").locator("fieldset fieldset > legend");
  await expect(titles.nth(0)).toHaveText("Genres");
  await expect(titles.nth(1)).toHaveText("Decades");
  await display.keyboard.press("Escape");

  await display.getByRole("button", { name: "Start the draft" }).click();
  const lot = (page: typeof ana) => page.getByRole("region", { name: "Up for auction" });
  await expect(lot(display)).toBeVisible();
  await expect(lot(ana)).toBeVisible();
  // The display has room for the round's lots; a phone folds them away.
  await expect(display.getByTestId("round-lots")).toBeVisible();
  await expect(ana.getByTestId("round-lots")).toHaveCount(0);
  await expect(display.getByRole("button", { name: "Cancel draft" })).toBeVisible();
});

test("bids from players with short and long names don't move the artist on the display", async ({
  browser,
  request,
}) => {
  const players = [await guest(request, "Al"), await guest(request, "Bartholomew")];
  const code = await lobby(request, players, { display: true });
  const display = await browserFor(browser);
  // An iPad on its side.
  await display.setViewportSize({ width: 1024, height: 698 });
  await display.goto(`/r/${code}/display`);
  const phones = [await browserFor(browser, players[0]), await browserFor(browser, players[1])];
  for (const phone of phones) await phone.goto(`/r/${code}`);
  await phones[0]!.getByRole("button", { name: "Start the draft" }).click();

  const lot = display.getByRole("region", { name: "Up for auction" });
  const artist = lot.getByRole("heading");
  await expect(artist).toBeVisible();
  const before = await artist.boundingBox();

  // The draft order is random, so either player opens.
  await expect(phones[0]!.getByRole("timer")).toBeVisible();
  const opens = await phones[0]!.getByLabel("Your opening offer").isVisible();
  const [opener, bidder] = opens ? [phones[0]!, phones[1]!] : [phones[1]!, phones[0]!];
  await opener.getByRole("button", { name: /^Open/, disabled: false }).last().click();
  const bids = display.getByRole("region", { name: "Bids" }).getByRole("listitem");
  await expect(bids).toHaveCount(1);
  expect(await artist.boundingBox()).toEqual(before);

  await bidder.getByRole("button", { name: /^Bid/ }).click();
  await expect(bids).toHaveCount(2);
  expect(await artist.boundingBox()).toEqual(before);
});
