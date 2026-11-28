import { expect, test, type Page } from "@playwright/test";
import { browserFor, guest, lobby, playDraft } from "./helpers.ts";

// Three players draft (quickly, over the room server, the way the web app does),
// then vote on the vote page with one outsider. The owner closes voting, and both
// picks must match the ballots cast.

const ranking = (page: Page) => page.getByRole("list", { name: "Your ranking, best first" });
const rowNames = async (page: Page) =>
  (await ranking(page).getByRole("listitem").allTextContents()).map(
    // "1 Ana 2 pts": the position, then the name.
    (text) => text.match(/^\s*\d+\s*([A-Za-z]+)/)![1]!,
  );

/** Orders the ballot from the keyboard: each lineup's handle moves up with the ↑ key. */
async function arrange(page: Page, order: string[]) {
  await expect(ranking(page).getByRole("listitem")).toHaveCount(order.length);
  for (const [target, name] of order.entries()) {
    const index = (await rowNames(page)).indexOf(name);
    if (index <= target) continue;
    await page.getByRole("button", { name: new RegExp(`^${name}, number`) }).focus();
    for (let i = index; i > target; i--) await page.keyboard.press("ArrowUp");
    expect((await rowNames(page))[target]).toBe(name);
  }
}

/** Drags `name`'s row by its handle onto the first row, as a finger would. */
async function dragToTop(page: Page, name: string) {
  // The ballot comes after the lineups, so it can start below the fold; the mouse only works on screen.
  await ranking(page).scrollIntoViewIfNeeded();
  const rows = ranking(page).getByRole("listitem");
  const handle = ranking(page).getByRole("button", { name: new RegExp(`^${name}, number`) });
  const from = (await handle.boundingBox())!;
  const to = (await rows.first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
}

async function vote(page: Page) {
  await page.getByRole("button", { name: "Vote", exact: true }).click();
  await expect(page.getByText("Votes are final.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm vote" }).click();
  await expect(page.getByRole("list", { name: "Your ballot" })).toBeVisible();
}

test("three players and an outsider vote, the owner closes voting, and both picks match", async ({
  browser,
  request,
}) => {
  // 15 lots, each followed by the break, which the config shortens.
  test.setTimeout(90_000);

  const [ana, ben, cal] = await Promise.all(
    ["Ana", "Ben", "Cal"].map((name) => guest(request, name)),
  );
  const code = await lobby(request, [ana!, ben!, cal!], { votingAudience: "link" });
  await playDraft(code, [ana!, ben!, cal!]);

  // Ana ranks Cal over Ben, from the keyboard. Cal: 2 points, Ben: 1.
  const anaPage = await browserFor(browser, ana);
  await anaPage.goto(`/vote/${code}`);
  await expect(anaPage.getByRole("button", { name: "Abstain" })).toBeVisible();
  await arrange(anaPage, ["Cal", "Ben"]);
  await vote(anaPage);
  await expect(anaPage.getByRole("heading", { name: "Live standings" })).toBeVisible();

  // Ben drags Cal to the top. Cal: 2, Ana: 1.
  const benPage = await browserFor(browser, ben);
  await benPage.goto(`/vote/${code}`);
  await expect(ranking(benPage)).toBeVisible();
  if ((await rowNames(benPage))[0] !== "Cal") await dragToTop(benPage, "Cal");
  expect(await rowNames(benPage)).toEqual(["Cal", "Ana"]);
  await vote(benPage);
  // Ana's page shows Ben's ballot as it comes in, sooner than a poll would.
  await expect(anaPage.getByRole("region", { name: "Players' pick" })).toContainText("2 ballots", {
    timeout: 5_000,
  });

  // Cal ranks Ana over Ben. Ana: 2, Ben: 1.
  const calPage = await browserFor(browser, cal);
  await calPage.goto(`/vote/${code}`);
  await arrange(calPage, ["Ana", "Ben"]);
  await vote(calPage);

  // An outsider with the link ranks all three: Ben 3, Ana 2, Cal 1.
  const fan = await browserFor(browser);
  await fan.goto(`/vote/${code}`);
  await arrange(fan, ["Ben", "Ana", "Cal"]);
  await vote(fan);
  await expect(fan.getByText(/4 ballots in/)).toBeVisible();
  await expect(fan.getByRole("heading", { name: "Live standings" })).toHaveCount(0);

  // Ana, the owner, closes voting early.
  await anaPage.getByRole("button", { name: "End voting", exact: true }).click();
  await anaPage.getByRole("button", { name: "End voting now" }).click();
  await expect(anaPage.getByRole("heading", { name: "Results" })).toBeVisible();

  // Everyone sees the same result, without reloading. Players: Cal 4, Ana 3, Ben 2. Crowd: Ben 3, Ana 2, Cal 1.
  await expect(fan.getByRole("heading", { name: "Results" })).toBeVisible({ timeout: 5_000 });
  for (const page of [anaPage, fan]) {
    const players = page
      .getByRole("list", { name: "Players' pick standings" })
      .getByRole("listitem");
    await expect(players).toHaveText([/Cal.*4 points/, /Ana.*3 points/, /Ben.*2 points/]);
    const crowd = page.getByRole("list", { name: "Crowd pick standings" }).getByRole("listitem");
    await expect(crowd).toHaveText([/Ben.*3 points/, /Ana.*2 points/, /Cal.*1 point/]);
  }
});
