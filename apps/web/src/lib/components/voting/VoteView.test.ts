import type { BallotResponse, Pick, ResultsResponse, VotesResponse } from "@draft/api";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { finishAnimationsAtOnce } from "#lib/fixtures/animations.ts";
import type { VoteApi } from "#lib/voting/ballot.ts";
import { apiError, resultsResponse } from "../../fixtures/api.ts";
import {
  ballotResponse,
  counts,
  fakeVoteApi,
  lineups,
  NOW,
  owner,
  votingView,
} from "../../fixtures/voting.ts";
import VoteView from "./VoteView.svelte";

finishAnimationsAtOnce();

const pick = (scores: Record<string, number>, overrides: Partial<Pick> = {}): Pick => {
  const standings = Object.entries(scores).map(([playerId, score]) => ({
    playerId,
    score,
    spent: 20,
    places: [],
  }));
  return {
    ballots: 2,
    standings,
    winners: [standings[0]!.playerId],
    tiebreak: "none",
    ...overrides,
  };
};

function show(api: VoteApi, pollMs?: number, guest = false) {
  return render(VoteView, {
    ...(pollMs !== undefined && { pollMs }),
    guest,
    code: "K7MPQ2",
    access: "public",
    results: null,
    shareUrl: "https://draft.party/vote/K7MPQ2",
    api,
    clock: () => NOW,
  });
}

test("head-to-head: a player concedes, confirms, and then sees the live standings", async () => {
  const user = userEvent.setup();
  const votes = vi
    .fn<VoteApi["votes"]>()
    .mockResolvedValueOnce(counts(0))
    .mockResolvedValueOnce({
      final: false,
      ballots: 1,
      tally: pick({ ben: 1, ana: 0 }, { ballots: 1 }),
    });
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse(
        { voterKind: "player", candidates: ["ben"] },
        { format: "head_to_head", audience: "players" },
        lineups.slice(0, 2),
      ),
    votes,
  });
  show(api);

  expect(await screen.findByRole("button", { name: "Abstain" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Concede to Ben?" }));

  // Votes are final, so there's a confirmation step, and a way back.
  const confirm = screen.getByRole("group", { name: "Confirm your vote" });
  expect(confirm.textContent).toMatch(/Votes are final/);
  expect(confirm.textContent).toMatch(/You're conceding to Ben/);
  expect(api.submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));

  expect(api.submit).toHaveBeenCalledWith(["ben"]);
  expect(await screen.findByRole("heading", { name: "Live standings" })).toBeTruthy();
  // Read-only: nothing to vote with any more.
  expect(screen.queryByRole("button", { name: /Concede|Confirm vote|^Vote$/ })).toBeNull();
  const standings = screen.getByRole("table", { name: "Standings" });
  expect(standings.textContent).toMatch(/Ben.*1/);
  // Your pick is circled in the table, rather than listed above it.
  const benRow = within(standings).getByRole("rowheader", { name: "Ben" }).closest("tr")!;
  expect(within(benRow).getByText(/including your vote/)).toBeTruthy();
  expect(screen.getByText("Your vote", { selector: "p" })).toBeTruthy();
});

test("head-to-head: once the opponent concedes, the other player has nothing to vote on", async () => {
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse(
        { voterKind: "player", candidates: ["ana"], opponentConceded: true },
        { format: "head_to_head", audience: "players" },
        lineups.slice(0, 2),
      ),
    votes: async () => ({
      final: false,
      ballots: 1,
      tally: pick({ ben: 1, ana: 0 }, { ballots: 1 }),
    }),
  });
  show(api);

  expect(await screen.findByText(/Ana conceded to you/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Concede|Vote/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Abstain" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Live standings" })).toBeTruthy();
  const standings = screen.getByRole("table", { name: "Standings" });
  expect(standings.textContent).toMatch(/Ben.*1/);
});

const headToHead = (you: Partial<BallotResponse["you"]>) =>
  ballotResponse(
    { voterKind: "player", candidates: ["ana"], ...you },
    { format: "head_to_head", audience: "players" },
    lineups.slice(0, 2),
  );
const conceded: VotesResponse = {
  final: false,
  ballots: 1,
  tally: pick({ ben: 1, ana: 0 }, { ballots: 1 }),
};

test("head-to-head: the page picks up the opponent's concession while it's open", async () => {
  let ana = "thinking";
  const api = fakeVoteApi({
    ballot: async () => headToHead({ opponentConceded: ana === "conceded" }),
    votes: async () => (ana === "conceded" ? conceded : counts(0)),
  });
  show(api, 20);

  expect(await screen.findByRole("button", { name: "Concede to Ana?" })).toBeTruthy();
  ana = "conceded";
  expect(await screen.findByText(/Ana conceded to you/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Concede to Ana?" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Live standings" })).toBeTruthy();
});

describe("live updates", () => {
  /** A fake room server connection, which the test tells about changes. */
  function liveApi(overrides: Partial<VoteApi> = {}) {
    let handlers: Parameters<NonNullable<VoteApi["watch"]>>[0] | undefined;
    const stop = vi.fn();
    const api = fakeVoteApi({
      ...overrides,
      watch: vi.fn((given) => {
        handlers = given;
        return stop;
      }),
    });
    return {
      api,
      stop,
      changed: () => handlers!.onChange(),
      live: (on: boolean) => handlers!.onLive(on),
    };
  }

  test("another ballot shows at once, without waiting for a poll", async () => {
    let ballots = 1;
    const { api, changed, live } = liveApi({
      ballot: vi.fn(async () =>
        ballotResponse({ voterKind: "crowd", ballot: { ranking: ["ana"], createdAt: "x" } }),
      ),
      votes: vi.fn(async () => counts(ballots)),
    });
    show(api, 3_600_000);

    expect(await screen.findByText("1 vote so far", { exact: false })).toBeTruthy();
    live(true);
    ballots = 2;
    changed();
    expect(await screen.findByText("2 votes so far", { exact: false })).toBeTruthy();
  });

  test("the owner closing voting shows the results at once", async () => {
    let closed = false;
    const { api, changed } = liveApi({
      ballot: vi.fn(async () =>
        ballotResponse({ ballot: { ranking: ["ben", "cal"], createdAt: "x" } }, { closed }),
      ),
      votes: vi.fn(async () => ({
        ...counts(2),
        final: closed,
        tally: pick({ ben: 3, cal: 1 }),
      })),
    });
    show(api, 3_600_000);

    expect(await screen.findByRole("heading", { name: "Live standings" })).toBeTruthy();
    closed = true;
    changed();
    expect(await screen.findByRole("heading", { name: "Results" })).toBeTruthy();
  });

  test("changes that arrive while the page is reading come in one more read", async () => {
    let release = () => {};
    const { api, changed } = liveApi();
    show(api, 3_600_000);
    await screen.findByRole("heading", { name: "Your vote" });
    const ballot = vi.mocked(api.ballot);
    ballot.mockImplementation(
      () => new Promise((resolve) => (release = () => resolve(ballotResponse({})))),
    );

    changed();
    changed();
    changed();
    expect(ballot).toHaveBeenCalledTimes(2);
    release();
    await waitFor(() => expect(ballot).toHaveBeenCalledTimes(3));
    release();
  });

  test("stops listening once voting has closed", async () => {
    const { api, stop } = liveApi({
      ballot: vi.fn(async () => ballotResponse({}, { closed: true })),
      votes: vi.fn(async () => ({
        ...counts(0),
        final: true,
        tally: pick({ ana: 0, ben: 0, cal: 0 }, { ballots: 0 }),
      })),
    });
    show(api);
    expect(await screen.findByRole("heading", { name: "Results" })).toBeTruthy();
    expect(api.watch).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });
});

test("head-to-head: conceding after the opponent already did shows their concession", async () => {
  const user = userEvent.setup();
  const ballot = vi
    .fn<VoteApi["ballot"]>()
    .mockResolvedValueOnce(headToHead({}))
    .mockResolvedValue(headToHead({ opponentConceded: true }));
  const api = fakeVoteApi({
    ballot,
    votes: vi.fn<VoteApi["votes"]>().mockResolvedValueOnce(counts(0)).mockResolvedValue(conceded),
    submit: async () => {
      throw apiError(409, "opponent_conceded");
    },
  });
  show(api);

  await user.click(await screen.findByRole("button", { name: "Concede to Ana?" }));
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));

  expect(await screen.findByText(/Ana conceded to you/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Concede|Confirm vote/ })).toBeNull();
});

test("head-to-head: a crowd voter picks a lineup, and can go back before confirming", async () => {
  const user = userEvent.setup();
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse(
        { voterKind: "crowd", candidates: ["ana", "ben"] },
        { format: "head_to_head" },
        lineups.slice(0, 2),
      ),
    votes: vi
      .fn<VoteApi["votes"]>()
      .mockResolvedValueOnce(counts(0))
      .mockResolvedValue({ ...counts(1), tally: pick({ ben: 1, ana: 0 }, { ballots: 1 }) }),
  });
  show(api);

  const vote = await screen.findByRole("button", { name: "Vote" });
  expect(vote.hasAttribute("disabled")).toBe(true);
  await user.click(screen.getByRole("radio", { name: "Ana" }));
  await user.click(vote);
  await user.click(screen.getByRole("button", { name: "Go back" }));
  await user.click(screen.getByRole("radio", { name: "Ben" }));
  await user.click(screen.getByRole("button", { name: "Vote" }));
  expect(screen.getByRole("group", { name: "Confirm your vote" }).textContent).toMatch(
    /You're voting for Ben/,
  );
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));

  expect(api.submit).toHaveBeenCalledWith(["ben"]);
  // Having voted, a crowd voter sees the standings so far.
  expect(await screen.findByRole("heading", { name: "Live standings" })).toBeTruthy();
});

test("ranked: reorders with the arrow keys on a handle, and your own lineup's place scores nothing", async () => {
  const user = userEvent.setup();
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse({ voterKind: "player", candidates: ["ana", "ben", "cal"], lineup: "ana" }),
  });
  show(api);

  const ranking = await screen.findByRole("list", { name: "Your ranking, best first" });
  const rows = () =>
    within(ranking)
      .getAllByRole("listitem")
      .map((row) => row.textContent);
  expect(rows()).toEqual([
    // Every place is worth what it is on anyone's ballot, and yours goes to nobody.
    expect.stringMatching(/1\s*Ana\s*You\s*No points/),
    expect.stringMatching(/2\s*Ben\s*2 pts/),
    expect.stringMatching(/3\s*Cal\s*1 pt/),
  ]);
  // No arrow buttons: the drag handle moves its lineup with the arrow keys.
  expect(screen.queryByRole("button", { name: /Move/ })).toBeNull();

  // The top lineup can't go higher.
  screen.getByRole("button", { name: "Ana (you), number 1" }).focus();
  await user.keyboard("{ArrowUp}");
  expect(rows()[0]).toMatch(/Ana/);

  screen.getByRole("button", { name: "Cal, number 3" }).focus();
  await user.keyboard("{ArrowUp}");
  expect(rows()).toEqual([
    expect.stringMatching(/Ana/),
    expect.stringMatching(/Cal\s*2 pts/),
    expect.stringMatching(/Ben\s*1 pt/),
  ]);
  expect(screen.getAllByRole("status").map((status) => status.textContent)).toContainEqual(
    expect.stringMatching(/Cal is now number 2 of 3/),
  );
  // The focus stays on the handle that moved, so the keys keep working.
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Cal, number 2");
  await user.keyboard("{ArrowUp}");
  expect(rows()).toEqual([
    expect.stringMatching(/Cal\s*3 pts/),
    expect.stringMatching(/Ana\s*You\s*No points/),
    expect.stringMatching(/Ben\s*1 pt/),
  ]);

  await user.click(screen.getByRole("button", { name: "Vote" }));
  expect(screen.getByRole("group", { name: "Confirm your vote" }).textContent).toMatch(
    /1\. Cal, 2\. Ana \(you\), 3\. Ben/,
  );
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));
  expect(api.submit).toHaveBeenCalledWith(["cal", "ana", "ben"]);
});

test("shows why a ballot was refused, and lets the voter try again", async () => {
  const user = userEvent.setup();
  const api = fakeVoteApi({
    ballot: async () => ballotResponse({ voterKind: "crowd", candidates: ["ana", "ben", "cal"] }),
    submit: vi.fn(async () => {
      throw apiError(409, "voting_closed");
    }),
  });
  show(api);

  await user.click(await screen.findByRole("button", { name: "Vote" }));
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/Voting has closed/);
  expect(screen.getByRole("button", { name: "Confirm vote" }).hasAttribute("disabled")).toBe(false);
});

test("someone who can't vote sees why, and no ballot", async () => {
  const api = fakeVoteApi({
    ballot: async () => ballotResponse({ voterKind: null }, { audience: "players" }),
  });
  show(api);

  expect(await screen.findByText("Only the players in this room can vote.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Vote" })).toBeNull();
});

test("once voting closes, everyone sees the result, with the tiebreak explained", async () => {
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse({ voterKind: null }, { closed: true, closesAt: new Date(NOW).toISOString() }),
    votes: async () => ({
      final: true,
      ballots: 4,
      tally: pick({ ben: 5, ana: 5, cal: 2 }, { ballots: 4, tiebreak: "spend" }),
    }),
  });
  show(api);

  expect(await screen.findByRole("heading", { name: "Results" })).toBeTruthy();
  expect(screen.getByText("Voting has closed.")).toBeTruthy();
  const standings = screen.getByRole("table", { name: "Standings" });
  expect(standings.textContent).toMatch(/Ben.*5.*Ana.*5.*Cal.*2/);
  expect(within(standings).getAllByLabelText("Winner")).toHaveLength(1);
  // The tie is settled on spend, so the tied lineups show theirs, and only they do.
  expect(within(standings).getAllByText("$20 spent")).toHaveLength(2);
  // The 1st column adds up to the votes, so there's no separate count.
  expect(screen.queryByText(/^4 votes/)).toBeNull();
  expect(screen.getByText(/Tied at the top, so the lineup that spent less wins\./)).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Owner controls" })).toBeNull();
});

test("once a ranked vote closes, shows how often each lineup was placed where, and your vote", async () => {
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse(
        {
          voterKind: "player",
          candidates: ["ben", "cal"],
          ballot: { ranking: ["cal", "ben"], createdAt: "x" },
        },
        { closed: true, closesAt: new Date(NOW).toISOString() },
      ),
    votes: async () => ({
      final: true,
      ballots: 3,
      // Ana's ballot (Cal, Ben), Ben's (Cal, Ana) and an outsider's (Ben, Cal, Ana).
      tally: pick({ cal: 6, ben: 4, ana: 2 }, { ballots: 3, winners: ["cal"] }),
    }),
  });
  const places: Record<string, number[]> = { cal: [2, 1, 0], ben: [1, 1, 0], ana: [0, 1, 1] };
  const votes = api.votes;
  api.votes = async () => {
    const response = await votes();
    for (const standing of response.tally!.standings) standing.places = places[standing.playerId]!;
    return response;
  };
  show(api);

  const table = await screen.findByRole("table");
  const rows = within(table)
    .getAllByRole("row")
    .map((row) =>
      [...row.querySelectorAll("th, td")].map((cell) =>
        cell.textContent?.replace(/\s+/g, " ").trim(),
      ),
    );
  expect(rows).toEqual([
    ["Lineup", "1st", "2nd", "3rd", "Points"],
    ["Cal", "2, including your vote", "1", "0", "6"],
    ["Ben", "1", "1, including your vote", "0", "4"],
    ["Ana", "0", "1", "1", "2"],
  ]);
  expect(screen.queryByText(/votes/)).toBeNull();
  // One table, not a second one for the standings.
  expect(screen.getAllByRole("table", { name: "Standings" })).toHaveLength(1);
});

test("once a head-to-head vote closes, shows the votes in the same table, and your pick", async () => {
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse(
        {
          voterKind: "crowd",
          candidates: ["ana", "ben"],
          ballot: { ranking: ["ben"], createdAt: "x" },
        },
        { format: "head_to_head", closed: true, closesAt: new Date(NOW).toISOString() },
        lineups.slice(0, 2),
      ),
    votes: async () => ({
      final: true,
      ballots: 4,
      tally: pick({ ana: 2, ben: 2 }, { ballots: 4, tiebreak: "spend", winners: ["ana"] }),
    }),
  });
  show(api);

  const table = await screen.findByRole("table", { name: "Standings" });
  const rows = within(table)
    .getAllByRole("row")
    .map((row) =>
      [...row.querySelectorAll("th, td")].map((cell) =>
        cell.textContent?.replace(/\s+/g, " ").trim(),
      ),
    );
  // One pick per ballot: a single column of votes, with no places.
  expect(rows).toEqual([
    ["Lineup", "Votes"],
    ["Ana $20 spent", "2"],
    ["Ben $20 spent", "2, including your vote"],
  ]);
  expect(within(table).getAllByLabelText("Winner")).toHaveLength(1);
  expect(screen.getByText("Tied at the top, so the lineup that spent less wins.")).toBeTruthy();
  expect(screen.queryByText(/4 votes/)).toBeNull();
  expect(screen.getAllByRole("table", { name: "Standings" })).toHaveLength(1);
});

test("shows the time left and who can vote while voting is open", async () => {
  show(fakeVoteApi());
  expect(await screen.findByText("3 hours")).toBeTruthy();
  expect(screen.getByText(/Anyone with the link/)).toBeTruthy();
});

test("the owner's controls appear only for the owner", async () => {
  show(fakeVoteApi());
  await screen.findByText("3 hours");
  expect(screen.queryByRole("region", { name: "Owner controls" })).toBeNull();
});

test("the owner closes voting early, after confirming, and then sees the results", async () => {
  const user = userEvent.setup();
  const votes = vi
    .fn<VoteApi["votes"]>()
    .mockResolvedValueOnce(counts(1))
    .mockResolvedValue({
      final: true,
      ballots: 1,
      tally: pick({ ben: 2, cal: 1, ana: 0 }, { ballots: 1 }),
    });
  const api = fakeVoteApi({ room: async () => owner, votes });
  show(api);

  expect(await screen.findByRole("region", { name: "Owner controls" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "End voting" }));
  const dialog = await screen.findByRole("dialog", { name: "End voting now?" });
  expect(api.close).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "End voting now" }));

  expect(api.close).toHaveBeenCalledOnce();
  expect(await screen.findByRole("heading", { name: "Results" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Owner controls" })).toBeNull();
});

test("the owner changes the voting window, and an API error is shown clearly", async () => {
  const user = userEvent.setup();
  const update = vi
    .fn<VoteApi["update"]>()
    .mockRejectedValueOnce(apiError(403, "not_owner"))
    .mockResolvedValueOnce(votingView({ windowHours: 48 }));
  const api = fakeVoteApi({ room: async () => owner, update });
  show(api);

  // In the share dialog, next to who can vote: there's no separate settings dialog.
  expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
  await user.click(await screen.findByRole("button", { name: "Share" }));
  const dialog = await screen.findByRole("dialog", { name: "Share the vote" });
  const save = within(dialog).getByRole("button", { name: "Save voting window" });
  expect(save.hasAttribute("disabled")).toBe(true);
  const window = within(dialog).getByLabelText("Voting window");
  await user.clear(window);
  await user.type(window, "48");
  await user.click(save);
  expect(update).toHaveBeenCalledWith({ windowHours: 48 });
  expect((await screen.findByRole("alert")).textContent).toMatch(/Only the room owner can do that/);

  await user.click(save);
  expect(update).toHaveBeenCalledTimes(2);
  // Saved: the dialog stays open for the link, with nothing left to save.
  await vi.waitFor(() => expect(save.hasAttribute("disabled")).toBe(true));
  expect(within(dialog).queryByRole("alert")).toBeNull();
});

test("the owner opens the vote to anyone with the link from the share dialog, next to the link", async () => {
  const user = userEvent.setup();
  const update = vi
    .fn<VoteApi["update"]>()
    .mockRejectedValueOnce(apiError(403, "not_owner"))
    .mockResolvedValueOnce(votingView({ audience: "link" }));
  const api = fakeVoteApi({
    room: async () => owner,
    ballot: async () => ballotResponse({}, { audience: "players" }),
    update,
  });
  show(api);

  await user.click(await screen.findByRole("button", { name: "Share" }));
  const dialog = await screen.findByRole("dialog", { name: "Share the vote" });
  const link = within(dialog).getByLabelText<HTMLInputElement>("Voting link");
  expect(link.value).toBe("https://draft.party/vote/K7MPQ2");
  const group = within(dialog).getByRole("radiogroup", { name: "Who can vote" });
  expect(
    within(group)
      .getByRole("radio", { name: /Players only/ })
      .getAttribute("aria-checked"),
  ).toBe("true");

  await user.click(within(group).getByRole("radio", { name: /Anyone with the link/ }));
  expect(update).toHaveBeenCalledWith({ audience: "link" });
  expect((await within(dialog).findByRole("alert")).textContent).toMatch(
    /Only the room owner can do that/,
  );
  // A failed save goes back to what's saved.
  expect(
    within(group)
      .getByRole("radio", { name: /Players only/ })
      .getAttribute("aria-checked"),
  ).toBe("true");

  await user.click(within(group).getByRole("radio", { name: /Anyone with the link/ }));
  await vi.waitFor(() =>
    expect(
      within(group)
        .getByRole("radio", { name: /Anyone with the link/ })
        .getAttribute("aria-checked"),
    ).toBe("true"),
  );
  expect(within(dialog).queryByRole("alert")).toBeNull();
  // The card says who can vote now.
  await user.keyboard("{Escape}");
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText(/Anyone with the link/)).toBeTruthy();
});

test("the owner can't pick a voting window that has already run out", async () => {
  const user = userEvent.setup();
  const update = vi.fn<VoteApi["update"]>();
  show(fakeVoteApi({ room: async () => owner, update }));

  await user.click(await screen.findByRole("button", { name: "Share" }));
  const dialog = await screen.findByRole("dialog", { name: "Share the vote" });
  // The draft ended 21 hours ago.
  expect(within(dialog).getByText(/so at least 22 hours/)).toBeTruthy();
  const window = within(dialog).getByLabelText("Voting window", { exact: true });
  expect(window.getAttribute("min")).toBe("22");
  await user.clear(window);
  await user.type(window, "21");
  const save = within(dialog).getByRole("button", { name: "Save voting window" });
  expect(save.hasAttribute("disabled")).toBe(true);
  await user.click(save);
  expect(update).not.toHaveBeenCalled();
});

test("only the owner hears that a players-only vote ends once every player is done", async () => {
  const user = userEvent.setup();
  const ballot = async () => ballotResponse({}, { audience: "players" });
  show(fakeVoteApi({ room: async () => owner, ballot }));
  // Not on the page itself: to the players it's just the time left.
  await screen.findByText("3 hours");
  expect(screen.queryByText(/voting ends 10 seconds later/)).toBeNull();
  await user.click(await screen.findByRole("button", { name: "Share" }));
  const dialog = await screen.findByRole("dialog", { name: "Share the vote" });
  expect(within(dialog).getByText(/voting ends 10 seconds later/)).toBeTruthy();
});

test("anyone can pass the link on once outside voters are allowed", async () => {
  show(fakeVoteApi());
  expect(await screen.findByRole("button", { name: "Share the vote" })).toBeTruthy();
});

test("a players-only vote has no share button for players", async () => {
  show(fakeVoteApi({ ballot: async () => ballotResponse({}, { audience: "players" }) }));
  await screen.findByText("3 hours");
  expect(screen.queryByRole("button", { name: "Share the vote" })).toBeNull();
});

test("before the draft ends, says voting hasn't opened", () => {
  const api = fakeVoteApi();
  render(VoteView, {
    code: "K7MPQ2",
    access: "not_finished",
    results: null,
    shareUrl: "x",
    api,
    clock: () => NOW,
  });
  expect(screen.getByText("Voting opens when the draft ends.")).toBeTruthy();
  expect(api.ballot).not.toHaveBeenCalled();
});

test("live standings show the order so far, with no winner, tiebreak or spend", async () => {
  const api = fakeVoteApi({
    ballot: async () => ballotResponse({ abstained: true }),
    votes: async () => ({
      final: false,
      ballots: 1,
      tally: pick({ ben: 3, ana: 3, cal: 0 }, { ballots: 1, tiebreak: "spend" }),
    }),
  });
  show(api);

  const standings = await screen.findByRole("table", { name: "Standings" });
  expect(standings.textContent).toMatch(/Ben.*3.*Ana.*3/);
  expect(standings.textContent).not.toMatch(/spent/);
  expect(screen.queryByLabelText("Winner")).toBeNull();
  expect(screen.queryByText(/Tied at the top/)).toBeNull();
});

test("with no ballots yet, says so, instead of crowning a winner on spend", async () => {
  const api = fakeVoteApi({
    ballot: async () =>
      ballotResponse({
        voterKind: "player",
        candidates: ["ben", "cal"],
        abstained: true,
      }),
    votes: async () => ({
      final: false,
      ballots: 0,
      tally: pick({ ben: 0, ana: 0, cal: 0 }, { ballots: 0, tiebreak: "spend" }),
    }),
  });
  show(api);

  expect(await screen.findByText("No votes yet.")).toBeTruthy();
  expect(screen.queryByRole("table", { name: "Standings" })).toBeNull();
  expect(screen.queryByText(/Tied at the top/)).toBeNull();
});

describe("names while voting is open", () => {
  const serverResults = (anonymous: boolean): ResultsResponse => ({
    code: "K7MPQ2",
    status: "voting",
    votingAudience: "link",
    genres: [],
    decades: [],
    budget: 30,
    anonymous,
    naming: false,
    players: (anonymous ? ["Lineup A", "Lineup B"] : ["Ana", "Ben"]).map((displayName, i) => ({
      playerId: ["ben", "ana"][i]!,
      displayName,
      color: anonymous ? null : (["orange", "blue"] as const)[i]!,
      lineupName: null,
      spent: 20,
      remaining: 10,
      lineup: [],
    })),
  });
  // The server's copy hides the names from everyone: it renders without a token.
  const showWith = (api: VoteApi) =>
    render(VoteView, {
      code: "K7MPQ2",
      access: "public",
      results: serverResults(true),
      shareUrl: "https://draft.party/vote/K7MPQ2",
      api,
      clock: () => NOW,
    });

  // Each has voted, so the lineups are listed in full.
  const voted = { ballot: { ranking: ["ben", "ana"], createdAt: "x" } };

  test("someone outside the group sees labels, not names", async () => {
    const api = fakeVoteApi({
      ballot: async () => ({
        ...ballotResponse({ voterKind: "crowd", candidates: ["ben", "ana"], ...voted }),
        anonymous: true,
        lineups: [
          { playerId: "ben", displayName: "Lineup A", color: null, lineupName: null },
          { playerId: "ana", displayName: "Lineup B", color: null, lineupName: null },
        ],
      }),
      results: async () => serverResults(true),
    });
    showWith(api);
    expect(await screen.findByRole("heading", { name: "Lineup A" })).toBeTruthy();
    expect(screen.queryByText("Ana")).toBeNull();
  });

  test("a player gets the names with their own token", async () => {
    const api = fakeVoteApi({
      ballot: async () => ballotResponse({ candidates: ["ana"], ...voted }),
      results: vi.fn(async () => serverResults(false)),
    });
    showWith(api);
    await waitFor(() => expect(api.results).toHaveBeenCalled());
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Lineup A" })).toBeNull();
  });
});

describe("puts the lineups", () => {
  const results = async (): Promise<ResultsResponse> => ({
    code: "K7MPQ2",
    status: "voting",
    votingAudience: "link",
    genres: [],
    decades: [],
    budget: 30,
    anonymous: false,
    naming: false,
    players: [
      {
        playerId: "ana",
        displayName: "Ana",
        color: null,
        lineupName: null,
        spent: 20,
        remaining: 10,
        lineup: [],
      },
      {
        playerId: "ben",
        displayName: "Ben",
        color: null,
        lineupName: null,
        spent: 20,
        remaining: 10,
        lineup: [],
      },
    ],
  });
  const lineupsFirst = () =>
    !!(
      screen
        .getByRole("heading", { name: "The lineups" })
        .compareDocumentPosition(
          screen.getByRole("heading", { level: 2, name: /Your vote|Live standings|Results/ }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING
    );

  test("only once the ballot is in, since it lists each lineup's artists", async () => {
    const withArtists = async () => {
      const loaded = await results();
      const entry = { artistId: "a1", name: "Harry Styles", tier: 1, price: 5 };
      return {
        ...loaded,
        players: loaded.players.map((p) => (p.playerId === "ben" ? { ...p, lineup: [entry] } : p)),
      };
    };
    show(
      fakeVoteApi({
        results: withArtists,
        ballot: async () =>
          ballotResponse({ voterKind: "crowd", candidates: ["ana", "ben", "cal"] }),
      }),
    );
    const ranking = await screen.findByRole("list", { name: "Your ranking, best first" });
    // Not the full list too: the ballot's rows open each lineup.
    expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();
    await waitFor(() => expect(within(ranking).getByText("Harry Styles")).toBeTruthy());

    // Tapping a lineup opens its artists in full, and tapping it again closes them.
    const user = userEvent.setup();
    const row = within(ranking).getByRole("button", { name: /^Ben/, expanded: false });
    await user.click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
    const artists = within(ranking).getByRole("list", { name: "Ben's artists" });
    expect(within(artists).getByRole("link", { name: /Harry Styles/ })).toBeTruthy();
    await user.click(row);
    await waitFor(() =>
      expect(within(ranking).queryByRole("list", { name: "Ben's artists" })).toBeNull(),
    );

    // Starting a drag shuts every open lineup, so the rows are short to drag past.
    await user.click(row);
    expect(within(ranking).getByRole("list", { name: "Ben's artists" })).toBeTruthy();
    await fireEvent.pointerDown(within(ranking).getByRole("button", { name: /^Ana, number/ }), {
      button: 0,
    });
    expect(row.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() =>
      expect(within(ranking).queryByRole("list", { name: "Ben's artists" })).toBeNull(),
    );
    await fireEvent.pointerUp(window);
  });

  test("after the standings once they've voted", async () => {
    const ballot = async () => ballotResponse({ ballot: { ranking: ["ben"], createdAt: "x" } });
    show(fakeVoteApi({ results, ballot }));
    await screen.findByRole("heading", { name: "The lineups" });
    expect(lineupsFirst()).toBe(false);
  });

  describe("on a head-to-head ballot, open in full", () => {
    const withArtists = async (): Promise<ResultsResponse> => {
      const loaded = await results();
      return {
        ...loaded,
        players: loaded.players.map((player) => ({
          ...player,
          lineup: [
            {
              artistId: `${player.playerId}-1`,
              name: player.playerId === "ana" ? "Harry Styles" : "Dua Lipa",
              tier: 1,
              price: 5,
            },
          ],
        })),
      };
    };
    const headToHead = (you: Partial<BallotResponse["you"]>) => async () =>
      ballotResponse(you, { format: "head_to_head" }, lineups.slice(0, 2));

    test("for the crowd, to pick the better one", async () => {
      const user = userEvent.setup();
      const api = fakeVoteApi({
        results: withArtists,
        ballot: headToHead({ voterKind: "crowd", candidates: ["ana", "ben"] }),
      });
      show(api);
      const group = await screen.findByRole("radiogroup", { name: "The better lineup" });
      await waitFor(() =>
        expect(within(group).getByRole("list", { name: "Ben's artists" })).toBeTruthy(),
      );
      expect(within(group).getByRole("link", { name: /Harry Styles/ })).toBeTruthy();
      // The ballot holds them, so the full list waits.
      expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();

      await user.click(within(group).getByRole("radio", { name: "Ben" }));
      await user.click(screen.getByRole("button", { name: "Vote" }));
      await user.click(screen.getByRole("button", { name: "Confirm vote" }));
      expect(api.submit).toHaveBeenCalledWith(["ben"]);
    });

    test("for a player, their opponent's then their own, to decide whether to concede", async () => {
      show(
        fakeVoteApi({
          results: withArtists,
          ballot: headToHead({ voterKind: "player", candidates: ["ben"], lineup: "ana" }),
        }),
      );
      const both = await screen.findByRole("list", { name: "The two lineups" });
      await waitFor(() =>
        expect(within(both).getByRole("list", { name: "Ana's artists" })).toBeTruthy(),
      );
      expect(
        within(both)
          .getAllByRole("listitem")
          .filter((item) => item.parentElement === both)
          .map((item) => item.textContent?.match(/^\s*(\w+)/)?.[1]),
      ).toEqual(["Ben", "Ana"]);
      expect(within(both).getByText("You")).toBeTruthy();
      expect(within(both).queryByRole("radio")).toBeNull();
      expect(screen.getByRole("button", { name: "Concede to Ben?" })).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();
    });
  });

  test("for someone who can't vote, who has no ballot to judge them on", async () => {
    show(fakeVoteApi({ results, ballot: async () => ballotResponse({ voterKind: null }) }));
    await screen.findByText("Only the players in this room can vote.");
    expect(screen.getByRole("heading", { name: "The lineups" })).toBeTruthy();
  });

  test("with the draft settings next to the ballot", async () => {
    show(
      fakeVoteApi({ results: async () => ({ ...(await results()), genres: ["indie", "folk"] }) }),
    );
    await screen.findByRole("button", { name: /^Vote$/ });
    const settings = within(screen.getByRole("region", { name: "Draft settings" }));
    expect(
      within(settings.getByRole("list", { name: "Genres" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent?.trim()),
    ).toEqual(["Indie", "Folk"]);
    expect(settings.getByText("$30 per player")).toBeTruthy();
  });

  test("with the draft settings above them once they've voted", async () => {
    const ballot = async () => ballotResponse({ ballot: { ranking: ["ben"], createdAt: "x" } });
    show(fakeVoteApi({ results, ballot }));
    const settings = await screen.findByRole("region", { name: "Draft settings" });
    expect(screen.getByRole("region", { name: "The lineups" }).contains(settings)).toBe(true);
    expect(within(settings).getByText("$30 per player")).toBeTruthy();
    expect(screen.getAllByRole("region", { name: "Draft settings" })).toHaveLength(1);
  });
});

test("after voting, the page goes back up to the card, now at the top, and focuses it", async () => {
  const user = userEvent.setup();
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  show(fakeVoteApi({ ballot: async () => ballotResponse({ candidates: ["ben", "cal"] }) }));

  await user.click(await screen.findByRole("button", { name: /^Vote$/ }));
  expect(scrollTo).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm vote" }));

  await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 })));
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { level: 2, name: /Your vote|Live standings/ }),
  );
  scrollTo.mockRestore();
});

test("a guest whose browser an account in the room signed out of is told to sign in", async () => {
  show(
    fakeVoteApi({ ballot: async () => ballotResponse({ voterKind: null, signedOutPlayer: true }) }),
  );
  const link = await screen.findByRole("link", { name: "Sign in" });
  expect(link.getAttribute("href")).toBe("/sign-in?room=K7MPQ2");
  expect(screen.getByText(/You play in this room/)).toBeTruthy();
  expect(screen.queryByText("Only the players in this room can vote.")).toBeNull();
});

describe("abstaining", () => {
  const live: VotesResponse = {
    final: false,
    ballots: 1,
    tally: pick({ ben: 2, cal: 1 }, { ballots: 1 }),
  };

  test("a player confirms abstaining, which is final, and sees the live standings", async () => {
    const user = userEvent.setup();
    const votes = vi
      .fn<VoteApi["votes"]>()
      .mockResolvedValueOnce(counts(1))
      .mockResolvedValue(live);
    const api = fakeVoteApi({
      ballot: async () => ballotResponse({ candidates: ["ben", "cal"] }),
      votes,
    });
    show(api);

    await user.click(await screen.findByRole("button", { name: "Abstain" }));
    // Final, so there's a confirmation step, and a way back.
    const confirm = screen.getByRole("group", { name: "Confirm abstaining" });
    expect(confirm.textContent).toMatch(/Abstaining is final/);
    expect(api.abstain).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Go back" }));
    expect(screen.getByRole("button", { name: /^Vote$/ })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Abstain" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(api.abstain).toHaveBeenCalledOnce();
    expect(await screen.findByText(/You abstained/)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Live standings" })).toBeTruthy();
    // Nothing to vote with any more.
    expect(screen.queryByRole("button", { name: /^Vote$|Abstain|Vote instead/ })).toBeNull();
  });

  test("a player who abstained earlier sees that, not the ballot", async () => {
    const api = fakeVoteApi({
      ballot: async () => ballotResponse({ candidates: ["ben", "cal"], abstained: true }),
      votes: async () => live,
    });
    show(api);

    expect(await screen.findByText(/You abstained/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Live standings" })).toBeTruthy();
  });

  test("the crowd can't abstain", async () => {
    show(
      fakeVoteApi({
        ballot: async () => ballotResponse({ voterKind: "crowd", candidates: ["ana", "ben"] }),
      }),
    );
    expect(await screen.findByRole("button", { name: /^Vote$/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abstain" })).toBeNull();
  });

  test("shows why abstaining failed", async () => {
    const user = userEvent.setup();
    const api = fakeVoteApi({
      ballot: async () => ballotResponse({ candidates: ["ben", "cal"] }),
      abstain: vi.fn(async () => {
        throw apiError(409, "voting_closed");
      }),
    });
    show(api);

    await user.click(await screen.findByRole("button", { name: "Abstain" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeTruthy();
  });
});

describe("offers a guest an account to save the draft", () => {
  const prompt = () => screen.queryByText("Save this draft");
  const voted = { ballot: { ranking: ["ben", "cal"], createdAt: "x" } };

  test("once they've voted, linking to sign-up or sign-in and back", async () => {
    show(fakeVoteApi({ ballot: async () => ballotResponse(voted) }), undefined, true);

    expect(await screen.findByText("Save this draft")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Create an account" }).getAttribute("href")).toBe(
      "/sign-up?room=K7MPQ2",
    );
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe(
      "/sign-in?room=K7MPQ2",
    );
  });

  test("once their head-to-head opponent conceded, leaving nothing to vote on", async () => {
    const ballot = async () =>
      ballotResponse(
        { candidates: ["ben"], opponentConceded: true },
        { format: "head_to_head" },
        lineups.slice(0, 2),
      );
    show(fakeVoteApi({ ballot }), undefined, true);

    expect(await screen.findByText("Save this draft")).toBeTruthy();
  });

  test("once they've abstained", async () => {
    show(fakeVoteApi({ ballot: async () => ballotResponse({ abstained: true }) }), undefined, true);
    expect(await screen.findByText("Save this draft")).toBeTruthy();
  });

  test("not while their ballot is still to fill in", async () => {
    show(fakeVoteApi(), undefined, true);
    await screen.findByRole("button", { name: "Abstain" });
    expect(prompt()).toBeNull();
  });

  test("not to the crowd, who have no draft to save", async () => {
    const ballot = async () => ballotResponse({ voterKind: "crowd", ...voted });
    show(fakeVoteApi({ ballot }), undefined, true);
    await screen.findByText("Votes in");
    expect(prompt()).toBeNull();
  });

  test("not once they're signed in", async () => {
    show(fakeVoteApi({ ballot: async () => ballotResponse(voted) }));
    await screen.findByText("Votes in");
    expect(prompt()).toBeNull();
  });
});

describe("naming the festivals", () => {
  const naming = { naming: true, opensAt: new Date(NOW + 45_000).toISOString() };

  test("a player names their festival before the ballot, which waits for voting to open", async () => {
    const user = userEvent.setup();
    const api = fakeVoteApi({
      ballot: async () =>
        ballotResponse({ lineup: "ana", candidates: ["ana", "ben", "cal"] }, naming),
    });
    show(api);
    expect(await screen.findByRole("heading", { name: "Name your festival" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Room K7MPQ2");
    expect(screen.getByText("45 seconds")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Vote" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();

    await user.type(screen.getByLabelText("Festival name"), "Anapalooza");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(api.nameLineup).toHaveBeenCalledWith("Anapalooza");
    expect(await screen.findByText("Saved")).toBeTruthy();
  });

  test("a player sees their own lineup while naming it, and nobody else's", async () => {
    const [ana, ben] = resultsResponse().players;
    const api = fakeVoteApi({
      ballot: async () => ballotResponse({ lineup: "ana", candidates: ["ana", "ben"] }, naming),
      results: async () =>
        resultsResponse({
          naming: true,
          players: [
            { ...ana!, playerId: "ana" },
            { ...ben!, playerId: "ben" },
          ],
        }),
    });
    show(api);
    const lineup = within(await screen.findByRole("list", { name: "Your lineup" }));
    expect(lineup.getByText("Radiohead")).toBeTruthy();
    expect(lineup.getByText("Björk")).toBeTruthy();
    expect(screen.queryByText("Blur")).toBeNull();
  });

  test("anyone else gets one line until voting opens: no card, no sharing", async () => {
    const api = fakeVoteApi({
      ballot: async () =>
        ballotResponse({ voterKind: "crowd", candidates: ["ana", "ben"] }, naming),
    });
    show(api);
    expect(await screen.findByText(/The players are naming their festivals/)).toBeTruthy();
    expect(screen.getByText("45 seconds")).toBeTruthy();
    expect(screen.queryByLabelText("Festival name")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share the vote" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();
  });

  test("once voting is open, the names show on the ballot and can't be changed", async () => {
    const api = fakeVoteApi({
      ballot: async () => ({
        ...ballotResponse({ voterKind: "crowd", candidates: ["ben", "ana"] }),
        anonymous: true,
        lineups: [
          { playerId: "ben", displayName: "Lineup A", color: null, lineupName: "Bentonbury" },
          { playerId: "ana", displayName: "Lineup B", color: null, lineupName: null },
        ],
      }),
    });
    show(api);
    expect(await screen.findByText("Bentonbury")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Vote on room K7MPQ2");
    expect(screen.getByText("Lineup A")).toBeTruthy();
    expect(screen.queryByLabelText("Festival name")).toBeNull();
  });

  test("the server keeps the lineups back too, so they don't show before the ballot loads", () => {
    render(VoteView, {
      code: "K7MPQ2",
      access: "public",
      results: resultsResponse({ naming: true }),
      shareUrl: "https://draft.party/vote/K7MPQ2",
      api: fakeVoteApi({ ballot: () => new Promise(() => {}) }),
      clock: () => NOW,
    });
    expect(screen.queryByRole("heading", { name: "The lineups" })).toBeNull();
  });
});
