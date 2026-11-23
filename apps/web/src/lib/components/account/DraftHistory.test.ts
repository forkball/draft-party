import type { HistoryResponse, HistoryRoom } from "@draft/api";
import { render, screen, within } from "@testing-library/svelte";
import { expect, test } from "vitest";
import { apiError } from "../fixtures.ts";
import DraftHistory from "./DraftHistory.svelte";

const room = (overrides: Partial<HistoryRoom>): HistoryRoom => ({
  code: "K7MPQ2",
  draftedAt: "2026-11-18T12:00:00Z",
  status: "closed",
  players: ["Ana", "Ben", "Cal"],
  displayName: "Ana",
  spent: 27,
  lineup: [
    { artistId: "radiohead", name: "Radiohead", tier: 1, price: 18 },
    { artistId: "khruangbin", name: "Khruangbin", tier: 3, price: 9 },
  ],
  playersPick: { winners: ["Ana"], youWon: true },
  crowdPick: { winners: ["Ben"], youWon: false },
  ...overrides,
});

const history =
  (rooms: HistoryRoom[], totals = { drafts: rooms.length, playersPickWins: 1, crowdPickWins: 0 }) =>
  async (): Promise<HistoryResponse> => ({ totals, rooms });

test("shows the totals and each draft's players, results and lineup", async () => {
  render(DraftHistory, { load: history([room({})]) });

  const link = await screen.findByRole("link", { name: "K7MPQ2" });
  const item = link.closest("li")!;
  const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
  expect([stat("Drafts"), stat("Players' pick wins"), stat("Crowd pick wins")]).toEqual([
    "1",
    "1",
    "0",
  ]);
  expect(link.getAttribute("href")).toBe("/vote/K7MPQ2");
  expect(within(item).getByText("With Ben and Cal")).toBeTruthy();
  expect(within(item).getByText("You won")).toBeTruthy();
  expect(within(item).getByText("Ben won")).toBeTruthy();
  const lineup = within(item).getByRole("list", { name: "Your lineup in K7MPQ2" });
  expect(
    within(lineup)
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual([
    expect.stringMatching(/Headliner\s*Radiohead\s*\$18/),
    expect.stringMatching(/Mid-card\s*Khruangbin\s*\$9/),
  ]);
});

test.each([
  { pick: { winners: ["Ana", "Ben"], youWon: true }, text: "You shared it" },
  { pick: { winners: ["Ben", "Cal"], youWon: false }, text: "Ben and Cal shared it" },
])("says $text", async ({ pick, text }) => {
  render(DraftHistory, { load: history([room({ playersPick: pick })]) });

  expect(await screen.findByText(text)).toBeTruthy();
});

test("says when nobody from the crowd voted", async () => {
  render(DraftHistory, { load: history([room({ crowdPick: null })]) });

  expect(await screen.findByText("No crowd votes")).toBeTruthy();
});

test("links to the vote while it's still open, without results", async () => {
  render(DraftHistory, {
    load: history([room({ status: "voting", playersPick: null, crowdPick: null })]),
  });

  expect((await screen.findByRole("link", { name: "Go to the vote" })).getAttribute("href")).toBe(
    "/vote/K7MPQ2",
  );
  expect(screen.queryByText("Players' pick")).toBeNull();
});

test("says what will show before any draft finishes", async () => {
  render(DraftHistory, { load: history([], { drafts: 0, playersPickWins: 0, crowdPickWins: 0 }) });

  expect(await screen.findByText(/Your finished drafts show here/)).toBeTruthy();
});

test("shows an error when it can't load", async () => {
  render(DraftHistory, { load: () => Promise.reject(apiError(403, "not_signed_in")) });

  expect(await screen.findByRole("alert")).toBeTruthy();
});
