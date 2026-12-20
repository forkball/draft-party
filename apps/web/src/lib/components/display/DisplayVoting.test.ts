import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { ballotResponse, fakeVoteApi, NOW } from "#lib/fixtures/voting.ts";
import DisplayVoting from "./DisplayVoting.svelte";

const show = (naming: boolean) =>
  render(DisplayVoting, {
    api: fakeVoteApi({
      ballot: async () =>
        ballotResponse(
          { voterKind: "crowd" },
          naming ? { naming: true, opensAt: new Date(NOW + 45_000).toISOString() } : {},
        ),
    }),
    voteUrl: "https://draft.party/vote/K7MPQ2",
    clock: () => NOW,
  });

test("while the players name their festivals, it says when voting opens, not where to vote", async () => {
  show(true);
  expect(await screen.findByRole("heading", { name: "Name your festivals" })).toBeTruthy();
  expect(screen.getByText("Voting opens in")).toBeTruthy();
  expect(screen.getByText("45 seconds")).toBeTruthy();
  expect(screen.queryByText("https://draft.party/vote/K7MPQ2")).toBeNull();
});

test("once voting opens, it shows where to vote", async () => {
  show(false);
  expect(await screen.findByRole("heading", { name: "Vote on your phones" })).toBeTruthy();
  expect(screen.getByText("https://draft.party/vote/K7MPQ2")).toBeTruthy();
});
