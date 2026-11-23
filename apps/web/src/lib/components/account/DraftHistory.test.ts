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
  playersPick: { winners: ["Ana"], youWon: true },
  crowdPick: { winners: ["Ben"], youWon: false },
  ...overrides,
});

const history =
  (rooms: HistoryRoom[], totals = { drafts: rooms.length, playersPickWins: 1, crowdPickWins: 0 }) =>
  async (): Promise<HistoryResponse> => ({ totals, rooms });

/** The card for the room with `code`: one link. */
const card = (code: string) => screen.findByRole("link", { name: new RegExp(code) });

test("shows the totals, and links each draft's card to its room", async () => {
  render(DraftHistory, { load: history([room({})]) });

  const link = await card("K7MPQ2");
  const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
  expect([stat("Drafts"), stat("Players' pick wins"), stat("Crowd pick wins")]).toEqual([
    "1",
    "1",
    "0",
  ]);
  expect(link.getAttribute("href")).toBe("/vote/K7MPQ2");
  expect(within(link).getByText("With Ben and Cal")).toBeTruthy();
  expect(within(link).getByText("You won")).toBeTruthy();
  // Someone else's crowd pick isn't worth a mention.
  expect(within(link).queryByText(/crowd pick/)).toBeNull();
});

test.each([
  { playersPick: { winners: ["Ben"], youWon: false }, text: "Ben won" },
  { playersPick: { winners: ["Ana", "Ben"], youWon: true }, text: "You shared the win" },
  { playersPick: { winners: ["Ben", "Cal"], youWon: false }, text: "Ben and Cal shared the win" },
])("says $text", async ({ playersPick, text }) => {
  render(DraftHistory, { load: history([room({ playersPick })]) });

  expect(within(await card("K7MPQ2")).getByText(text)).toBeTruthy();
});

test.each([
  { winners: ["Ana"], text: "Won the crowd pick" },
  { winners: ["Ana", "Ben"], text: "Shared the crowd pick" },
])("says $text when it's yours", async ({ winners, text }) => {
  render(DraftHistory, {
    load: history([
      room({
        playersPick: { winners: ["Ben"], youWon: false },
        crowdPick: { winners, youWon: true },
      }),
    ]),
  });

  expect(within(await card("K7MPQ2")).getByText(text)).toBeTruthy();
});

test("says voting is open until it ends", async () => {
  render(DraftHistory, {
    load: history([room({ status: "voting", playersPick: null, crowdPick: null })]),
  });

  expect(within(await card("K7MPQ2")).getByText(/Voting\s+open/)).toBeTruthy();
});

test("says what will show before any draft finishes", async () => {
  render(DraftHistory, {
    load: history([], { drafts: 0, playersPickWins: 0, crowdPickWins: 0 }),
  });

  expect(await screen.findByText(/Your finished drafts show here/)).toBeTruthy();
});

test("shows an error when it can't load", async () => {
  render(DraftHistory, { load: () => Promise.reject(apiError(403, "not_signed_in")) });

  expect(await screen.findByRole("alert")).toBeTruthy();
});
