import { render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
import type { RoomView } from "@draft/api";
import { ballotResponse, fakeVoteApi, NOW, owner } from "#lib/fixtures/voting.ts";
import DisplayVoting from "./DisplayVoting.svelte";

const show = (naming: boolean, room?: RoomView) =>
  render(DisplayVoting, {
    api: fakeVoteApi({
      ...(room && { room: async () => room }),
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
  // Nothing about voting while the ballot loads either.
  expect(screen.getByRole("heading").textContent.trim()).toBe("The draft is over");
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

test("the room owner gets their controls once voting opens, and nobody else does", async () => {
  const { unmount } = show(false);
  await screen.findByRole("heading", { name: "Vote on your phones" });
  expect(screen.queryByRole("button", { name: "End voting" })).toBeNull();
  unmount();

  show(false, { ...owner, you: { ...owner.you!, joined: false } });
  expect(await screen.findByRole("button", { name: "End voting" })).toBeTruthy();
});
