import { expect, test } from "@playwright/test";
import { browserFor, guest, lobby, nameFestivals, playDraft } from "./helpers.ts";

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

  // The display plays the artists, so the phones offer no sample.
  await expect(lot(ana).getByRole("button", { name: /sample of/ })).toHaveCount(0);
  await expect(ana.getByText("The room's shared display plays each artist.")).toBeVisible();
  // "Play" or "Stop": the sample may have started by now, where Deezer answers.
  await expect(
    lot(display).getByRole("button", { name: /(Play a|Stop the) sample of/ }),
  ).toBeVisible();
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
