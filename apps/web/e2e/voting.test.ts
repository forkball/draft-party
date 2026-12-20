import { expect, test, type Page } from "@playwright/test";
import { browserFor, guest, lobby, nameFestivals, playDraft } from "./helpers.ts";

// Three players draft (quickly, over the room server, the way the web app does),
// then vote on the vote page with one outsider. While voting is open, everyone sees
// the lineups by festival name, or a label for one left unnamed, never by player.
// The owner closes voting, and the result must count every ballot.

const ranking = (page: Page) => page.getByRole("list", { name: "Your ranking, best first" });
const rowNames = async (page: Page) =>
  (await ranking(page).getByRole("listitem").allTextContents()).map(
    // "1 Ana You No points" or "1 Lineup A 3 pts": the position, then the name or label.
    (text) => text.match(/^\s*\d+\s*(Lineup [A-Z]|[A-Za-z]+)/)![1]!,
  );

/** Orders the ballot from the keyboard: each lineup's handle moves up with the ↑ key. */
async function arrange(page: Page, order: string[]) {
  await expect(ranking(page).getByRole("listitem")).toHaveCount(order.length);
  for (const [target, name] of order.entries()) {
    const index = (await rowNames(page)).indexOf(name);
    if (index <= target) continue;
    await page.getByRole("button", { name: new RegExp(`^${name}(?: \\(you\\))?, number`) }).focus();
    for (let i = index; i > target; i--) await page.keyboard.press("ArrowUp");
    expect((await rowNames(page))[target]).toBe(name);
  }
}

/** Drags `name`'s row by its handle onto the first row, as a finger would. */
async function dragToTop(page: Page, name: string) {
  // The mouse only works on screen.
  await ranking(page).scrollIntoViewIfNeeded();
  const rows = ranking(page).getByRole("listitem");
  const handle = ranking(page).getByRole("button", {
    name: new RegExp(`^${name}(?: \\(you\\))?, number`),
  });
  // Rows slide into place after each move, so measure them once they've stopped.
  await handle.hover({ trial: true });
  await rows.first().hover({ trial: true });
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
  await expect(page.getByRole("heading", { name: "Live standings" })).toBeVisible();
}

test("three players and an outsider vote, the owner closes voting, and the result counts them all", async ({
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
  // Cal skips naming, so his lineup goes by the only label, Lineup A.
  await nameFestivals(request, code, [ana!, ben!, cal!], { Ana: "Anafest", Ben: "Benfest" });

  // Ana ranks Cal over Ben, and herself last, from the keyboard. Cal: 3 points, Ben: 2,
  // as on anyone's ballot.
  const anaPage = await browserFor(browser, ana);
  await anaPage.goto(`/vote/${code}`);
  await expect(anaPage.getByRole("button", { name: "Abstain" })).toBeVisible();
  // Not even the players see who drafted which.
  await expect(ranking(anaPage).getByText("Ben", { exact: true })).toHaveCount(0);
  await arrange(anaPage, ["Lineup A", "Benfest", "Anafest"]);
  await vote(anaPage);
  await expect(anaPage.getByRole("heading", { name: "Live standings" })).toBeVisible();

  // Ben drags Cal from the bottom to the top, across two rows, then puts Ana over
  // himself. Cal: 3, Ana: 2.
  const benPage = await browserFor(browser, ben);
  await benPage.goto(`/vote/${code}`);
  await expect(ranking(benPage)).toBeVisible();
  await arrange(benPage, ["Anafest", "Benfest", "Lineup A"]);
  await dragToTop(benPage, "Lineup A");
  expect((await rowNames(benPage))[0]).toBe("Lineup A");
  await arrange(benPage, ["Lineup A", "Anafest", "Benfest"]);
  await vote(benPage);
  // Ana's page shows Ben's ballot as it comes in, sooner than a poll would.
  // Cal: 3 from Ana and 3 from Ben.
  await expect(
    anaPage.getByRole("table", { name: "Standings" }).getByRole("row", { name: /^Lineup A/ }),
  ).toHaveText(/6\s*$/, { timeout: 5_000 });

  // Cal ranks Ana over Ben. Ana: 3, Ben: 2.
  const calPage = await browserFor(browser, cal);
  await calPage.goto(`/vote/${code}`);
  await arrange(calPage, ["Anafest", "Benfest", "Lineup A"]);
  await vote(calPage);

  // An outsider with the link sees the same festivals, and ranks all three: Ana 3, Ben 2, Cal 1.
  const fan = await browserFor(browser);
  await fan.goto(`/vote/${code}`);
  await expect(ranking(fan).getByText("Lineup A")).toBeVisible();
  await expect(fan.getByText("Ana", { exact: true })).toHaveCount(0);
  // The full list waits for the ballot: the rows open each lineup instead.
  await expect(fan.getByRole("heading", { name: "The lineups" })).toHaveCount(0);
  await arrange(fan, ["Anafest", "Benfest", "Lineup A"]);
  await vote(fan);
  // Having voted, the outsider sees the standings so far, still without names.
  await expect(fan.getByRole("heading", { name: "Live standings" })).toBeVisible();
  await expect(fan.getByRole("table", { name: "Standings" }).getByText("Anafest")).toBeVisible();
  await expect(fan.getByText("Ana", { exact: true })).toHaveCount(0);

  // Ana, the owner, closes voting early.
  await anaPage.getByRole("button", { name: "End voting", exact: true }).click();
  await anaPage.getByRole("button", { name: "End voting now" }).click();
  await expect(anaPage.getByRole("heading", { name: "Results" })).toBeVisible();

  // Everyone sees the same result, with names, without reloading.
  // Players: Cal 6, Ana 5, Ben 4. Outsider: Ana 3, Ben 2, Cal 1.
  await expect(fan.getByRole("heading", { name: "Results" })).toBeVisible({ timeout: 5_000 });
  for (const page of [anaPage, fan]) {
    const rows = page.getByRole("table", { name: "Standings" }).getByRole("row");
    await expect(rows).toHaveText([
      /Lineup/,
      /^\s*Ana[^]*8\s*$/,
      /^\s*Cal[^]*7\s*$/,
      /^\s*Ben[^]*6\s*$/,
    ]);
  }
  await expect(fan.getByRole("list", { name: "Ana's lineup" })).toBeVisible();

  // The outsider's own ballot is highlighted where it placed each lineup.
  // Ana won, so hers is the first row under the header.
  await expect(fan.getByRole("table", { name: "Standings" }).getByRole("row").nth(1)).toHaveText(
    /Ana\s*2, including your vote\s*1\s*0\s*8/,
  );
});

test("in a room of five, a player taps their top 3, and the result scores them 3, 2 and 1", async ({
  browser,
  request,
}) => {
  // 25 lots, each followed by the break, which the config shortens.
  test.setTimeout(150_000);

  const players = await Promise.all(
    ["Ana", "Ben", "Cal", "Dee", "Eve"].map((name) => guest(request, name)),
  );
  const code = await lobby(request, players, { maxPlayers: 5, votingAudience: "link" });
  await playDraft(code, players);
  const fests = Object.fromEntries(players.map(({ name }) => [name, `${name}fest`]));
  await nameFestivals(request, code, players, fests);

  const anaPage = await browserFor(browser, players[0]);
  await anaPage.goto(`/vote/${code}`);
  const picks = anaPage.getByRole("list", { name: "Your top 3" });
  // Everyone but Ana, who can't pick herself.
  await expect(picks.getByRole("listitem")).toHaveCount(4);
  await expect(anaPage.getByRole("button", { name: "Pick Anafest" })).toHaveCount(0);
  const voteButton = anaPage.getByRole("button", { name: "Vote", exact: true });
  await expect(voteButton).toBeDisabled();
  for (const name of ["Calfest", "Benfest", "Deefest"]) {
    await anaPage.getByRole("button", { name: `Pick ${name}` }).click();
  }
  await expect(anaPage.getByRole("button", { name: "Pick Evefest" })).toBeDisabled();
  await expect(anaPage.getByRole("button", { name: "Calfest, your 1st pick" })).toBeVisible();
  await vote(anaPage);

  await anaPage.getByRole("button", { name: "End voting", exact: true }).click();
  await anaPage.getByRole("button", { name: "End voting now" }).click();
  await expect(anaPage.getByRole("heading", { name: "Results" })).toBeVisible();
  const rows = anaPage.getByRole("table", { name: "Standings" }).getByRole("row");
  await expect(rows.first()).toHaveText(/Lineup\s*1st\s*2nd\s*3rd\s*Points/);
  await expect(rows.nth(1)).toHaveText(/Cal\s*1, including your vote\s*0\s*0\s*3/);
  await expect(rows.nth(2)).toHaveText(/Ben\s*0\s*1, including your vote\s*0\s*2/);
  await expect(rows.nth(3)).toHaveText(/Dee\s*0\s*0\s*1, including your vote\s*1/);
});

test("players name their festivals before the vote, which opens once they're done", async ({
  browser,
  request,
}) => {
  test.setTimeout(60_000);

  const [ana, ben] = await Promise.all(["Ana", "Ben"].map((name) => guest(request, name)));
  const code = await lobby(request, [ana!, ben!], { votingAudience: "link" });
  await playDraft(code, [ana!, ben!]);

  // While the players name theirs, there's no ballot, for them or anyone else.
  const fan = await browserFor(browser);
  await fan.goto(`/vote/${code}`);
  await expect(fan.getByText(/The players are naming their festivals/)).toBeVisible();
  await expect(fan.getByRole("button", { name: "Share the vote" })).toHaveCount(0);
  await expect(fan.getByLabel("Festival name")).toHaveCount(0);

  const anaPage = await browserFor(browser, ana);
  await anaPage.goto(`/vote/${code}`);
  await anaPage.getByLabel("Festival name").fill("Anapalooza");
  await anaPage.getByRole("button", { name: "Save" }).click();
  await expect(anaPage.getByText("Saved", { exact: true })).toBeVisible();
  await expect(anaPage.getByRole("button", { name: "Abstain" })).toHaveCount(0);

  // Ben skips: everyone's done, so voting opens on every page, sooner than a poll would.
  const benPage = await browserFor(browser, ben);
  await benPage.goto(`/vote/${code}`);
  await benPage.getByRole("button", { name: "Skip" }).click();
  for (const page of [anaPage, benPage, fan]) {
    await expect(page.getByLabel("Festival name")).toHaveCount(0, { timeout: 5_000 });
  }
  await expect(benPage.getByRole("button", { name: "Abstain" })).toBeVisible();

  // Everyone, Ben included, knows Ana's lineup by its name, and Ben's unnamed one by a label.
  for (const page of [benPage, fan]) {
    await expect(page.getByText("Anapalooza", { exact: true })).toBeVisible();
    await expect(page.getByText("Lineup A", { exact: true })).toBeVisible();
    await expect(page.getByText("Ana", { exact: true })).toHaveCount(0);
  }
});
