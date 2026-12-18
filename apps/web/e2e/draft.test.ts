import { expect, test, type Browser, type Page } from "@playwright/test";
import { browserFor, guest, lobby, playDraft } from "./helpers.ts";

async function player(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

/** Ana creates a room, Ben joins it and says he's ready, and Ana starts the draft. */
async function startDraft(ana: Page, ben: Page, bidCountdownSec?: number) {
  await ana.goto("/");
  await ana.getByRole("button", { name: "Create a room" }).click();
  await ana.getByLabel("Your name").fill("Ana");
  await ana.getByRole("button", { name: "Create room" }).click();
  await expect(ana).toHaveURL(/\/r\/[A-Z0-9]{6}$/);
  const code = ana.url().split("/r/")[1]!;

  await ben.goto(`/r/${code}`);
  await ben.getByLabel("Your name").fill("Ben");
  await ben.getByRole("button", { name: "Join" }).click();
  await expect(ana.getByRole("listitem").filter({ hasText: "Ben" })).toBeVisible();

  if (bidCountdownSec !== undefined) {
    await ana.getByLabel(/Bid countdown/).fill(String(bidCountdownSec));
    await ana.getByRole("button", { name: "Save settings" }).click();
    await expect(ana.getByRole("button", { name: "Save settings" })).toBeDisabled();
  }
  // Start stays off until Ben is ready, and turns on as his ready is broadcast.
  const start = ana.getByRole("button", { name: "Start the draft" });
  await expect(start).toBeDisabled();
  await ben.getByRole("button", { name: "I'm ready" }).click();
  await expect(start).toBeEnabled();
  await start.click();
}

const lot = (page: Page) => page.getByRole("region", { name: "Up for auction" });

test("the owner starts the draft, and both players see the same first lot", async ({ browser }) => {
  const ana = await player(browser);
  const ben = await player(browser);
  await startDraft(ana, ben);

  // Both screens switch to the draft as the start is broadcast, without a reload.
  for (const page of [ana, ben]) {
    await expect(lot(page)).toBeVisible();
    // The tier, not the badge on the player who opens.
    await expect(lot(page).locator("p", { hasText: /^Opener$/ })).toBeVisible();
    await expect(page.getByRole("timer")).toBeVisible();
  }
  const artist = await lot(ana).getByRole("heading").textContent();
  await expect(lot(ben).getByRole("heading")).toHaveText(artist!);

  // The draft order is random, so either player opens. Only the opener gets the offer field.
  const offerFields = await Promise.all(
    [ana, ben].map((page) => page.getByLabel("Your opening offer").count()),
  );
  expect(offerFields.sort()).toEqual([0, 1]);

  // Both players are online, in both strips.
  for (const page of [ana, ben]) {
    const strip = page.getByRole("list", { name: "Players, in draft order" });
    await expect(strip.getByText("Online,")).toHaveCount(2);
  }
});

// The shortest countdowns, so a lot takes about 10s.
test("two players play a lot, and both screens show the same winner, price and budgets", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const ana = await player(browser);
  const ben = await player(browser);
  await startDraft(ana, ben, 5);

  // The draft order is random, so either player can be the first opener.
  await expect(lot(ana)).toBeVisible();
  await expect(lot(ben)).toBeVisible();
  const anaOpens = await ana.getByLabel("Your opening offer").isVisible();
  const [opener, bidder] = anaOpens ? [ana, ben] : [ben, ana];
  const bidderName = anaOpens ? "Ben" : "Ana";

  // The opener moves the offer to $2 with the arrow keys and opens. The other
  // player bids $3, where their bid control starts.
  await opener.getByLabel("Your opening offer").focus();
  await opener.keyboard.press("ArrowRight");
  await opener.keyboard.press("ArrowRight");
  await opener.getByRole("button", { name: "Open at $2" }).click();
  await expect(lot(bidder)).toContainText("$2");
  await bidder.getByRole("button", { name: /Bid \$3/ }).click();
  for (const page of [ana, ben]) await expect(lot(page)).toContainText("$3");

  // Nobody bids again, so the countdown runs out and the bidder wins for $3. Both
  // screens are checked at once. Each waits for a break screen that already says
  // who won, in one step: the break the config sets is only 2 seconds, so waiting
  // for the screen and then reading it can miss it on a slow machine.
  await Promise.all(
    [ana, ben].map(async (page) => {
      await page
        .getByRole("region", { name: "Between artists" })
        .filter({ hasText: new RegExp(`(${bidderName}|You) won .* for \\$3`) })
        .waitFor({ timeout: 15_000 });
      const strip = page.getByRole("list", { name: "Players, in draft order" });
      const winner = strip.getByRole("listitem").filter({ hasText: bidderName });
      await expect(winner).toContainText("$27");
      await expect(winner).toContainText("1/5");
    }),
  );
});

test("when the draft finishes, both players are taken to the voting page", async ({
  browser,
  request,
}) => {
  // 10 lots, played over the room server so the test only waits for the breaks.
  // The browsers watch, the way a player would.
  test.setTimeout(60_000);
  const [ana, ben] = await Promise.all(["Ana", "Ben"].map((name) => guest(request, name)));
  const code = await lobby(request, [ana!, ben!]);
  const pages = await Promise.all([ana, ben].map((player) => browserFor(browser, player)));
  await Promise.all(pages.map((page) => page.goto(`/r/${code}`)));
  // Both online on both pages: their live connections are up, so they see the draft start.
  for (const page of pages) await expect(page.locator('[title="Online"]')).toHaveCount(2);

  await playDraft(code, [ana!, ben!]);

  // The draft-over card shows for a few seconds before the page moves on.
  for (const page of pages) await expect(page).toHaveURL(`/vote/${code}`, { timeout: 10_000 });
});
