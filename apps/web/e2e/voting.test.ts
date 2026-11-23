import type {
  ClientToServerEvents,
  DraftView,
  GuestResponse,
  RoomJoinAck,
  ServerToClientEvents,
} from "@draft/api";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

// Three players draft (quickly, over the room server, the way the web app does),
// then vote on the vote page with one outsider. The owner closes voting, and both
// picks must match the ballots cast.

const API_URL = "http://localhost:8080";
const WEB_URL = "http://localhost:5173";

type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface Player extends GuestResponse {
  name: string;
}

async function guest(request: APIRequestContext, name: string): Promise<Player> {
  const response = await request.post(`${API_URL}/api/guests`);
  expect(response.ok()).toBe(true);
  return { ...(await response.json()), name };
}

function connect(player: Player): RoomSocket {
  // The room server checks the Origin header, as it does for browsers.
  return io(API_URL, {
    auth: { token: player.token },
    transports: ["websocket"],
    extraHeaders: { origin: WEB_URL },
  });
}

/**
 * Plays the whole draft as fast as the rules allow: each opener opens at $1, and
 * everyone else folds, or passes when folding isn't offered, so every lot ends at
 * once and the draft only waits for the breaks between lots.
 */
async function playDraft(code: string, players: Player[]) {
  const sockets = players.map(connect);
  const done = new Promise<void>((resolve) => {
    sockets.forEach((socket, i) => {
      const me = players[i]!.playerId;
      const act = (view: DraftView) => {
        if (view.phase === "complete") return resolve();
        const lot = view.lot;
        if (!lot) return;
        if (lot.phase === "opening" && lot.openerId === me) {
          socket.emit("draft:open", { code, amount: 1 }, () => {});
        } else if (
          lot.phase === "bidding" &&
          lot.highBid?.playerId !== me &&
          !lot.passed.includes(me) &&
          !lot.folded.includes(me)
        ) {
          socket.emit("draft:fold", { code }, (ack) => {
            if (!ack.ok) socket.emit("draft:pass", { code }, () => {});
          });
        }
      };
      socket.on("draft:started", ({ draft }) => act(draft.view));
      socket.on("draft:update", ({ view }) => act(view));
    });
  });
  await Promise.all(
    sockets.map(
      (socket) =>
        new Promise<RoomJoinAck>((resolve) => socket.emit("room:join", { code }, resolve)),
    ),
  );
  await new Promise((resolve) => sockets[0]!.emit("room:start", { code }, resolve));
  await done;
  sockets.forEach((socket) => socket.disconnect());
}

/** A browser for `player`, signed in with their guest token. */
async function browserFor(browser: Browser, player?: Player): Promise<Page> {
  const context = await browser.newContext();
  if (player) {
    await context.addInitScript(
      (token) => localStorage.setItem("draft-party:guest-token", token),
      player.token,
    );
  }
  return context.newPage();
}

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
  // 15 lots, each followed by the break, which the config shortens to 2 seconds.
  test.setTimeout(90_000);

  const [ana, ben, cal] = await Promise.all(
    ["Ana", "Ben", "Cal"].map((name) => guest(request, name)),
  );
  const created = await request.post(`${API_URL}/api/rooms`, {
    headers: { authorization: `Bearer ${ana!.token}` },
    data: { displayName: "Ana", settings: { votingAudience: "link" } },
  });
  const { code } = await created.json();
  for (const player of [ben!, cal!]) {
    await request.post(`${API_URL}/api/rooms/${code}/players`, {
      headers: { authorization: `Bearer ${player.token}` },
      data: { displayName: player.name },
    });
    await request.patch(`${API_URL}/api/rooms/${code}/players/me`, {
      headers: { authorization: `Bearer ${player.token}` },
      data: { ready: true },
    });
  }
  await playDraft(code, [ana!, ben!, cal!]);

  // Ana ranks Cal over Ben, from the keyboard. Cal: 2 points, Ben: 1.
  const anaPage = await browserFor(browser, ana);
  await anaPage.goto(`/vote/${code}`);
  await expect(anaPage.getByText("Vote or abstain to see the live standings.")).toBeVisible();
  await arrange(anaPage, ["Cal", "Ben"]);
  await vote(anaPage);
  await expect(anaPage.getByRole("heading", { name: "Live: voting still open" })).toBeVisible();

  // Ben drags Cal to the top. Cal: 2, Ana: 1.
  const benPage = await browserFor(browser, ben);
  await benPage.goto(`/vote/${code}`);
  await expect(ranking(benPage)).toBeVisible();
  if ((await rowNames(benPage))[0] !== "Cal") await dragToTop(benPage, "Cal");
  expect(await rowNames(benPage)).toEqual(["Cal", "Ana"]);
  await vote(benPage);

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
  await expect(fan.getByRole("heading", { name: "Live: voting still open" })).toHaveCount(0);

  // Ana, the owner, closes voting early.
  await anaPage.reload();
  await anaPage.getByRole("button", { name: "End voting", exact: true }).click();
  await anaPage.getByRole("button", { name: "End voting now" }).click();
  await expect(anaPage.getByRole("heading", { name: "Results" })).toBeVisible();

  // Everyone sees the same result. Players: Cal 4, Ana 3, Ben 2. Crowd: Ben 3, Ana 2, Cal 1.
  for (const page of [anaPage, fan]) {
    if (page !== anaPage) await page.reload();
    const players = page
      .getByRole("list", { name: "Players' pick standings" })
      .getByRole("listitem");
    await expect(players).toHaveText([/Cal.*4 points/, /Ana.*3 points/, /Ben.*2 points/]);
    const crowd = page.getByRole("list", { name: "Crowd pick standings" }).getByRole("listitem");
    await expect(crowd).toHaveText([/Ben.*3 points/, /Ana.*2 points/, /Cal.*1 point/]);
  }
});
