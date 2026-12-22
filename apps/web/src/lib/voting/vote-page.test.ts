import type { BallotResponse, VotesResponse } from "@draft/api";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiError, resultsResponse } from "#lib/fixtures/api.ts";
import {
  ballotResponse,
  counts,
  fakeVoteApi,
  NOW,
  owner,
  votingView,
} from "#lib/fixtures/voting.ts";
import type { VoteApi } from "./ballot.ts";
import type { VoteWatchHandlers } from "./watch.ts";
import { VotePage, type VotePageOptions } from "./vote-page.svelte.ts";

const POLL_MS = 1_000;
const LIVE_POLL_MS = 5_000;

let stop: (() => void) | undefined;
let now = NOW;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  now = NOW;
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
});

/** Lets pending promises resolve, then runs the effects they set off. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}

function setup(api: VoteApi, options: Partial<VotePageOptions> = {}) {
  const page = new VotePage({
    access: "public",
    results: null,
    api,
    clock: () => now,
    pollMs: POLL_MS,
    livePollMs: LIVE_POLL_MS,
    ...options,
  });
  stop = page.start();
  return page;
}

/** A promise the test resolves when it chooses. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

test("loads the ballot, the votes, the lineups and who you are", async () => {
  const results = resultsResponse();
  const api = fakeVoteApi({
    ballot: vi.fn(async () =>
      ballotResponse({ candidates: ["ben", "zed"] }, {}, [
        { playerId: "p1", displayName: "Ana", color: "red", lineupName: null },
        { playerId: "ben", displayName: "Ben", color: null, lineupName: null },
      ]),
    ),
    room: vi.fn(async () => owner),
    results: vi.fn(async () => results),
  });
  const page = setup(api);
  await settle();

  expect(page.isOwner).toBe(true);
  expect(page.results).toEqual(results);
  expect(page.yourColor).toBe("red");
  expect(page.nameOf("ben")).toBe("Ben");
  expect(page.candidates).toEqual([
    { playerId: "ben", displayName: "Ben", color: null, lineupName: null },
    { playerId: "zed", displayName: "Unknown", color: null, lineupName: null },
  ]);
  expect(page.ranking).toBe(true);
  expect(page.settled).toBe(false);
});

test("keeps the server's lineups when they have names, and shows them without a room", async () => {
  const results = resultsResponse();
  const api = fakeVoteApi({ room: vi.fn(() => Promise.reject(new Error("offline"))) });
  const page = setup(api, { results });
  await settle();

  expect(api.results).not.toHaveBeenCalled();
  expect(page.results).toEqual(results);
  expect(page.isOwner).toBe(false);
  expect(page.ballot).not.toBeNull();
});

test("loads nothing before the draft ends", async () => {
  const api = fakeVoteApi();
  setup(api, { access: "not_finished" });
  await settle();

  expect(api.ballot).not.toHaveBeenCalled();
});

test("shows why the vote can't load", async () => {
  const failure = apiError(404, "room_not_found");
  const page = setup(fakeVoteApi({ ballot: vi.fn(() => Promise.reject(failure)) }));
  await settle();

  expect(page.failure).toEqual(failure);
});

test("polls while voting is open, slower while changes are pushed", async () => {
  let handlers: VoteWatchHandlers | undefined;
  const api = fakeVoteApi({ watch: (h) => ((handlers = h), () => {}) });
  const page = setup(api);
  await settle();
  expect(api.ballot).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(POLL_MS);
  expect(api.ballot).toHaveBeenCalledTimes(2);

  handlers!.onLive(true);
  flushSync();
  expect(page.live).toBe(true);
  await vi.advanceTimersByTimeAsync(POLL_MS);
  expect(api.ballot).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(LIVE_POLL_MS);
  expect(api.ballot).toHaveBeenCalledTimes(3);

  // A pushed change reads at once.
  handlers!.onChange();
  await settle();
  expect(api.ballot).toHaveBeenCalledTimes(4);
});

test("reads one at a time: changes during a read get a single read after it", async () => {
  const api = fakeVoteApi();
  const page = setup(api);
  await settle();
  const slow = deferred<BallotResponse>();
  vi.mocked(api.ballot).mockReturnValueOnce(slow.promise);

  page.refresh();
  page.refresh();
  page.refresh();
  expect(api.ballot).toHaveBeenCalledTimes(2);

  slow.resolve(ballotResponse({}));
  await settle();
  expect(api.ballot).toHaveBeenCalledTimes(3);
});

test("a poll that started before your vote doesn't undo it", async () => {
  const api = fakeVoteApi();
  const page = setup(api);
  await settle();
  const stale = deferred<BallotResponse>();
  vi.mocked(api.ballot).mockReturnValueOnce(stale.promise);

  page.refresh();
  const cast = { ranking: ["ben", "cal"], createdAt: "x" };
  page.voted(cast);
  stale.resolve(ballotResponse({}));
  await settle();

  expect(page.you?.ballot).toEqual(cast);
  expect(page.settled).toBe(true);
});

test("records abstaining and the owner's changes, and reads the votes again", async () => {
  const api = fakeVoteApi();
  const page = setup(api);
  await settle();

  page.abstained();
  expect(page.you?.abstained).toBe(true);

  const closesAt = new Date(NOW + 3_600_000).toISOString();
  page.votingChanged(votingView({ closesAt }));
  expect(page.voting?.closesAt).toBe(closesAt);
  await settle();
  expect(api.votes).toHaveBeenCalledTimes(3);
});

test("when the owner closes voting, an outsider's ballot is read again for the names", async () => {
  const hidden = {
    ...ballotResponse({ voterKind: "crowd" }),
    anonymous: true,
    lineups: [{ playerId: "ana", displayName: "Anafest", color: null, lineupName: null }],
  };
  const closed = ballotResponse({ voterKind: "crowd" }, { closed: true }, [
    { playerId: "ana", displayName: "Ana", color: "red", lineupName: "Anafest" },
  ]);
  const api = fakeVoteApi({
    ballot: vi.fn<VoteApi["ballot"]>().mockResolvedValueOnce(hidden).mockResolvedValue(closed),
  });
  const page = setup(api, { results: resultsResponse() });
  await settle();
  expect(page.nameOf("ana")).toBe("Anafest");

  page.votingChanged({ ...hidden.voting, closed: true });
  await settle();
  expect(page.nameOf("ana")).toBe("Ana");
  expect(page.lineupNameOf("ana")).toBe("Anafest");
});

test("a ballot call on an out-of-date view reads the vote again, and still fails", async () => {
  const conceded = apiError(409, "opponent_conceded");
  const api = fakeVoteApi({ submit: vi.fn(() => Promise.reject(conceded)) });
  const page = setup(api);
  await settle();

  await expect(page.submit(["ben"])).rejects.toBe(conceded);
  await settle();
  expect(api.ballot).toHaveBeenCalledTimes(2);
});

test("when the window runs out, it stops polling, reads the final votes and the names", async () => {
  const closesAt = new Date(NOW + 2_000).toISOString();
  const named = resultsResponse();
  const final: VotesResponse = { ...counts(2), final: true };
  const api = fakeVoteApi({
    ballot: vi.fn(async () => ballotResponse({}, { closesAt })),
    votes: vi.fn<VoteApi["votes"]>().mockResolvedValueOnce(counts(2)).mockResolvedValue(final),
    results: vi
      .fn<VoteApi["results"]>()
      .mockResolvedValueOnce(resultsResponse({ anonymous: true }))
      .mockResolvedValue(named),
  });
  const page = setup(api, { pollMs: 60_000 });
  await settle();
  expect(page.closed).toBe(false);
  expect(page.results?.anonymous).toBe(true);

  now += 2_000;
  // In the last minute the clock ticks every second.
  await vi.advanceTimersByTimeAsync(1_000);
  await settle();

  expect(page.closed).toBe(true);
  expect(page.votes).toEqual(final);
  expect(page.results).toEqual(named);
  const reads = vi.mocked(api.ballot).mock.calls.length;
  await vi.advanceTimersByTimeAsync(120_000);
  expect(api.ballot).toHaveBeenCalledTimes(reads);
});

/** The players are naming their lineups: voting opens in 30 seconds. */
const naming = { naming: true, opensAt: new Date(NOW + 30_000).toISOString() };

test("names your lineup while naming is open, and the lineups go by the names the ballot gives", async () => {
  const api = fakeVoteApi({
    ballot: vi.fn(async () => ballotResponse({ lineup: "ana", candidates: ["ben"] }, naming)),
  });
  const page = setup(api, { results: resultsResponse() });
  await settle();
  expect(page.naming).toBe(true);
  expect(page.canNameLineup).toBe(true);
  // No ballot to fill in until voting opens.
  expect(page.ranking).toBe(false);

  const reads = vi.mocked(api.ballot).mock.calls.length;
  await page.nameLineup("Anapalooza");
  flushSync();
  expect(api.nameLineup).toHaveBeenCalledWith("Anapalooza");
  // The last name in opens voting, so the vote is read again.
  expect(vi.mocked(api.ballot).mock.calls.length).toBe(reads + 1);
  await settle();

  // The ballot, read again, names each lineup as it's shown while voting: the lineups take that.
  vi.mocked(api.ballot).mockResolvedValue(
    ballotResponse({ lineup: "ana" }, naming, [
      { playerId: "a", displayName: "Ana Fest", color: null, lineupName: null },
    ]),
  );
  page.refresh();
  await settle();
  expect(page.shownResults?.players.find((p) => p.playerId === "a")).toMatchObject({
    displayName: "Ana Fest",
    color: null,
    lineupName: null,
  });
});

test("the time left to name ticks every second between polls", async () => {
  const api = fakeVoteApi({
    ballot: vi.fn(async () => ballotResponse({ lineup: "ana" }, naming)),
  });
  const page = setup(api, { pollMs: 60_000 });
  await settle();

  for (let second = 1; second <= 3; second++) {
    now = NOW + second * 1_000;
    await vi.advanceTimersByTimeAsync(1_000);
    flushSync();
    expect(page.now).toBe(now);
  }
  expect(api.ballot).toHaveBeenCalledTimes(1);
});

test("when naming runs out, the ballot is read again and voting starts", async () => {
  const api = fakeVoteApi({
    ballot: vi.fn(async () => ballotResponse({ lineup: "ana", candidates: ["ben"] }, naming)),
  });
  const page = setup(api);
  await settle();
  expect(page.naming).toBe(true);
  vi.mocked(api.ballot).mockResolvedValue(ballotResponse({ lineup: "ana", candidates: ["ben"] }));
  const reads = vi.mocked(api.ballot).mock.calls.length;

  now = NOW + 30_000;
  await vi.advanceTimersByTimeAsync(1_000);
  flushSync();
  await settle();
  expect(page.naming).toBe(false);
  expect(page.canNameLineup).toBe(false);
  expect(page.ranking).toBe(true);
  expect(vi.mocked(api.ballot).mock.calls.length).toBeGreaterThan(reads);
});

test.each([
  ["fast", 20_000],
  ["slow", -20_000],
])("naming ends with the server's clock on a device whose clock is %s", async (_, skew) => {
  let serverNow = NOW;
  const api = fakeVoteApi({
    ballot: async () => ({ ...ballotResponse({ lineup: "ana" }, naming), serverNow }),
  });
  const page = setup(api, { clock: () => serverNow + skew });
  await settle();
  expect(page.now).toBe(NOW);

  serverNow = NOW + 29_000;
  await vi.advanceTimersByTimeAsync(1_000);
  flushSync();
  expect(page.naming).toBe(true);

  serverNow = NOW + 30_000;
  await vi.advanceTimersByTimeAsync(1_000);
  flushSync();
  expect(page.naming).toBe(false);
});

test("without the server's clock, the page goes by the device's", async () => {
  const { serverNow: _, ...older } = ballotResponse({ lineup: "ana" }, naming);
  const page = setup(fakeVoteApi({ ballot: async () => older as BallotResponse }));
  await settle();
  expect(page.now).toBe(NOW);
  expect(page.naming).toBe(true);
});

test("only a player can name a lineup, and only while naming is open", async () => {
  const crowd = setup(
    fakeVoteApi({ ballot: async () => ballotResponse({ voterKind: "crowd" }, naming) }),
  );
  await settle();
  expect(crowd.naming).toBe(true);
  expect(crowd.canNameLineup).toBe(false);
  stop?.();

  const open = setup(fakeVoteApi({ ballot: async () => ballotResponse({ lineup: "ana" }) }));
  await settle();
  expect(open.canNameLineup).toBe(false);
});
