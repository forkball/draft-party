import { expect, test, type Browser, type Page } from "@playwright/test";

async function player(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

// TODO(#13): the room server can start a draft (#12) but not run one yet: there
// are no `draft:open` or `draft:bid` events and no timers. Unskip this when the
// live draft loop lands. It uses the shortest countdowns, so a lot takes about 10s.
test.skip("two players play a lot, and both screens show the same winner, price and budgets", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const ana = await player(browser);
  const ben = await player(browser);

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

  await ana.getByLabel(/Bid countdown/).fill("5");
  await ana.getByRole("button", { name: "Save settings" }).click();
  await expect(ana.getByRole("button", { name: "Save settings" })).toBeDisabled();
  await ana.getByRole("button", { name: "Start the draft" }).click();

  // The draft order is random, so either player can be the first opener.
  const lot = (page: Page) => page.getByRole("region", { name: "Up for auction" });
  await expect(lot(ana)).toBeVisible();
  await expect(lot(ben)).toBeVisible();
  const anaOpens = await ana.getByLabel("Your opening offer").isVisible();
  const [opener, bidder] = anaOpens ? [ana, ben] : [ben, ana];
  const bidderName = anaOpens ? "Ben" : "Ana";

  // The opener opens at $2 by keyboard. The other player bids $3 with the +$1 button.
  await opener.getByLabel("Your opening offer").fill("2");
  await opener.keyboard.press("Enter");
  await expect(lot(bidder)).toContainText("$2");
  await bidder.getByRole("button", { name: /Bid \$3/ }).click();
  for (const page of [ana, ben]) await expect(lot(page)).toContainText("$3");

  // Nobody bids again, so the countdown runs out and the bidder wins for $3.
  for (const page of [ana, ben]) {
    const brk = page.getByRole("region", { name: "Between artists" });
    await expect(brk).toContainText(new RegExp(`(${bidderName}|You) won .* for \\$3`), {
      timeout: 15_000,
    });
    const strip = page.getByRole("list", { name: "Players, in draft order" });
    await expect(strip.getByRole("listitem").filter({ hasText: bidderName })).toContainText("$27");
    await expect(strip.getByRole("listitem").filter({ hasText: bidderName })).toContainText("1/5");
  }
});
