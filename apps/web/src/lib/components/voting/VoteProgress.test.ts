import type { BallotResponse, VotesResponse } from "@draft/api";
import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { VotePage } from "#lib/voting/vote-page.svelte.ts";
import { ballotResponse, counts, fakeVoteApi, NOW, votingView } from "../../fixtures/voting.ts";
import VoteProgress from "./VoteProgress.svelte";

/** A vote page holding this ballot and these votes, without loading anything. */
function pageWith(ballot: BallotResponse, votes: VotesResponse) {
  const page = new VotePage({
    access: "public",
    results: null,
    api: fakeVoteApi(),
    clock: () => NOW,
  });
  page.ballot = ballot;
  page.votes = votes;
  return page;
}

test("before the results, says how many votes are in", () => {
  render(VoteProgress, { page: pageWith(ballotResponse({ abstained: true }), counts(4)) });
  expect(screen.getByText("You abstained.")).toBeTruthy();
  expect(screen.getByText("4 votes so far")).toBeTruthy();
});

test("names the opponent who conceded", () => {
  const ballot = ballotResponse({ opponentConceded: true, candidates: ["ben"] });
  render(VoteProgress, { page: pageWith(ballot, counts(0)) });
  expect(screen.getByText(/Ben conceded to you/)).toBeTruthy();
});

test("with live standings and no ballots yet, says so", () => {
  const votes = {
    ...counts(0),
    tally: { ballots: 0, standings: [], winners: [], tiebreak: "none" },
  };
  render(VoteProgress, { page: pageWith(ballotResponse({}), votes as VotesResponse) });
  expect(screen.getByText("No votes yet.")).toBeTruthy();
});

test("once voting closes, waits for the results", () => {
  const ballot = ballotResponse({}, votingView({ closed: true }));
  render(VoteProgress, { page: pageWith(ballot, counts(2)) });
  expect(screen.getByRole("status").textContent).toBe("Loading the results…");
});
